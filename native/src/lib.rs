//! Flint's dependency-free native pixel-processing core.
//! RGBA8, straight alpha, sRGB input/output. No codec or UI dependencies.
use std::sync::OnceLock;
#[cfg(not(target_arch = "wasm32"))]
pub mod codec;

pub const ABI_VERSION: u32 = 1;
pub const MAX_DIMENSION: u32 = 4096;
pub const MAX_SAMPLES: u8 = 8;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error { Dimensions, Allocation, FrameLength, TooManySamples, Empty }
impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{self:?}")
    }
}
impl std::error::Error for Error {}

pub fn rgba_len(width: u32, height: u32) -> Result<usize, Error> {
    if width == 0 || height == 0 || width > MAX_DIMENSION || height > MAX_DIMENSION {
        return Err(Error::Dimensions);
    }
    (width as usize).checked_mul(height as usize).and_then(|n| n.checked_mul(4)).ok_or(Error::Dimensions)
}
fn zero_vec<T: Default + Clone>(len: usize) -> Result<Vec<T>, Error> {
    let mut v = Vec::new();
    v.try_reserve_exact(len).map_err(|_| Error::Allocation)?;
    v.resize(len, T::default());
    Ok(v)
}
fn tables() -> &'static ([u16; 256], [u8; 4096]) {
    static TABLES: OnceLock<([u16; 256], [u8; 4096])> = OnceLock::new();
    TABLES.get_or_init(|| {
        let mut linear = [0; 256];
        let mut srgb = [0; 4096];
        for (i, v) in linear.iter_mut().enumerate() {
            let x = i as f64 / 255.0;
            *v = (4095.0 * if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) }).round() as u16;
        }
        for (i, v) in srgb.iter_mut().enumerate() {
            let x = i as f64 / 4095.0;
            *v = (255.0 * if x <= 0.0031308 { x * 12.92 } else { 1.055 * x.powf(1.0 / 2.4) - 0.055 }).round() as u8;
        }
        (linear, srgb)
    })
}
pub struct TemporalAccumulator {
    sum: Vec<u16>,
    count: u8,
}
impl TemporalAccumulator {
    pub fn new(width: u32, height: u32) -> Result<Self, Error> {
        Ok(Self { sum: zero_vec(rgba_len(width, height)?)?, count: 0 })
    }
    pub fn add(&mut self, frame: &[u8]) -> Result<(), Error> {
        if frame.len() != self.sum.len() { return Err(Error::FrameLength); }
        if self.count >= MAX_SAMPLES { return Err(Error::TooManySamples); }
        let (linear, _) = tables();
        for (p, a) in frame.chunks_exact(4).zip(self.sum.chunks_exact_mut(4)) {
            let alpha = p[3] as u32;
            a[3] += alpha as u16;
            for c in 0..3 {
                a[c] += ((linear[p[c] as usize] as u32 * alpha + 127) / 255) as u16;
            }
        }
        self.count += 1;
        Ok(())
    }
    pub fn finish_into(&self, output: &mut [u8]) -> Result<(), Error> {
        if self.count == 0 { return Err(Error::Empty); }
        if output.len() != self.sum.len() { return Err(Error::FrameLength); }
        let (_, srgb) = tables();
        let count = self.count as u32;
        for (p, a) in output.chunks_exact_mut(4).zip(self.sum.chunks_exact(4)) {
            let alpha = a[3] as u32;
            p[3] = ((alpha + count / 2) / count) as u8;
            for c in 0..3 {
                p[c] = if alpha == 0 { 0 } else {
                    srgb[((a[c] as u32 * 255 + alpha / 2) / alpha).min(4095) as usize]
                };
            }
        }
        Ok(())
    }
    pub fn finish(&self) -> Result<Vec<u8>, Error> {
        let mut output = zero_vec(self.sum.len())?;
        self.finish_into(&mut output)?;
        Ok(output)
    }
}

/// The WebAssembly adapter owns both buffers. JS accesses only the exported
/// buffer region. No raw pointer dereferences or native filesystem access.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    struct Session { accumulator: TemporalAccumulator, buffer: Vec<u8> }
    thread_local! { static SESSION: RefCell<Option<Session>> = const { RefCell::new(None) }; }
    #[no_mangle]
    pub extern "C" fn flint_abi_version() -> u32 { ABI_VERSION }
    #[no_mangle]
    pub extern "C" fn flint_begin(width: u32, height: u32) -> u32 {
        SESSION.with(|s| {
            *s.borrow_mut() = None;
            let result = (|| Ok::<_, Error>(Session {
                accumulator: TemporalAccumulator::new(width, height)?,
                buffer: zero_vec(rgba_len(width, height)?)?,
            }))();
            match result { Ok(session) => { *s.borrow_mut() = Some(session); 1 }, Err(_) => 0 }
        })
    }
    #[no_mangle]
    pub extern "C" fn flint_buffer_ptr() -> u32 {
        SESSION.with(|s| s.borrow_mut().as_mut().map_or(0, |v| v.buffer.as_mut_ptr() as u32))
    }
    #[no_mangle]
    pub extern "C" fn flint_buffer_len() -> u32 {
        SESSION.with(|s| s.borrow().as_ref().map_or(0, |v| v.buffer.len() as u32))
    }
    #[no_mangle]
    pub extern "C" fn flint_add() -> u32 {
        SESSION.with(|s| s.borrow_mut().as_mut().map_or(0, |v| v.accumulator.add(&v.buffer).is_ok() as u32))
    }
    #[no_mangle]
    pub extern "C" fn flint_finish() -> u32 {
        SESSION.with(|s| s.borrow_mut().as_mut().map_or(0, |v| v.accumulator.finish_into(&mut v.buffer).is_ok() as u32))
    }
    #[no_mangle]
    pub extern "C" fn flint_release() { SESSION.with(|s| *s.borrow_mut() = None); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn linear_light_and_alpha() {
        let mut a = TemporalAccumulator::new(1, 1).unwrap();
        a.add(&[0, 0, 0, 255]).unwrap(); a.add(&[255, 255, 255, 255]).unwrap();
        assert_eq!(a.finish().unwrap(), [188, 188, 188, 255]);
        let mut b = TemporalAccumulator::new(1, 1).unwrap();
        b.add(&[255, 0, 0, 255]).unwrap(); b.add(&[0, 255, 0, 0]).unwrap();
        assert_eq!(b.finish().unwrap(), [255, 0, 0, 128]);
    }
    #[test]
    fn bounds_and_error_recovery() {
        assert_eq!(rgba_len(0, 1), Err(Error::Dimensions));
        assert_eq!(rgba_len(4097, 1), Err(Error::Dimensions));
        let mut a = TemporalAccumulator::new(1, 1).unwrap();
        assert_eq!(a.finish(), Err(Error::Empty));
        assert_eq!(a.add(&[0]), Err(Error::FrameLength));
        for _ in 0..MAX_SAMPLES { a.add(&[255,255,255,255]).unwrap(); }
        assert_eq!(a.add(&[0,0,0,0]), Err(Error::TooManySamples));
        assert_eq!(a.finish().unwrap(), [255,255,255,255]);
    }
}
