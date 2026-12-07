use flint_core::{rgba_len, TemporalAccumulator, ABI_VERSION, MAX_SAMPLES};
use std::{env, fs::{File, OpenOptions}, io::{Read, Write}, path::Path};

fn run() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    if args.len() == 1 && args[0] == "--version" {
        println!("flint-core {} ABI {}", env!("CARGO_PKG_VERSION"), ABI_VERSION);
        return Ok(());
    }
    #[cfg(not(target_arch = "wasm32"))]
    if let Some(result) = flint_core::codec::dispatch(&args) { return result; }
    if args.len() < 6 || args[0] != "shutter" || args.len() - 4 > MAX_SAMPLES as usize {
        return Err("usage: flint-core shutter WIDTH HEIGHT OUTPUT.rgba INPUT1.rgba INPUT2.rgba [INPUT3.rgba ... INPUT8.rgba]".into());
    }
    let width: u32 = args[1].to_str().ok_or("invalid width")?.parse()?;
    let height: u32 = args[2].to_str().ok_or("invalid height")?.parse()?;
    let len = rgba_len(width, height)?;
    let mut acc = TemporalAccumulator::new(width, height)?;
    let mut frame = Vec::new();
    frame.try_reserve_exact(len)?;
    frame.resize(len, 0);
    for path in &args[4..] {
        let mut input = File::open(path)?;
        if input.metadata()?.len() != len as u64 { return Err("input is not the expected raw RGBA frame size".into()); }
        input.read_exact(&mut frame)?;
        let mut extra = [0u8; 1];
        if input.read(&mut extra)? != 0 { return Err("input has trailing bytes".into()); }
        acc.add(&frame)?;
    }
    acc.finish_into(&mut frame)?;
    // Never overwrite an existing project or source file.
    let output = Path::new(&args[3]);
    let mut file = OpenOptions::new().write(true).create_new(true).open(output)?;
    if let Err(e) = file.write_all(&frame).and_then(|_| file.sync_all()) {
        drop(file);
        let _ = std::fs::remove_file(output);
        return Err(e.into());
    }
    Ok(())
}
fn main() {
    if let Err(e) = run() { eprintln!("flint-core: {e}"); std::process::exit(1); }
}
