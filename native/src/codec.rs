//! Native-only local FFmpeg adapter. No shell, network protocols, playlists,
//! arbitrary command strings, or automatic download of executables.
use crate::rgba_len;
use std::{
    ffi::{OsStr, OsString},
    fs::{self, File, OpenOptions},
    io,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
const MAX_FRAMES: u64 = 1_000_000;

#[derive(Clone, Copy, Debug)]
pub enum Format { Mp4, Webm }
impl Format {
    pub fn parse(s: &OsStr) -> Result<Self> {
        match s.to_str() {
            Some("mp4") => Ok(Self::Mp4),
            Some("webm") => Ok(Self::Webm),
            _ => Err("format must be mp4 or webm".into()),
        }
    }
}
#[derive(Clone, Copy, Debug)]
pub struct VideoSpec { pub width: u32, pub height: u32, pub fps: u32 }
impl VideoSpec {
    fn validate(self) -> Result<usize> {
        if !(1..=120).contains(&self.fps) { return Err("fps must be 1–120".into()); }
        Ok(rgba_len(self.width,self.height)?)
    }
    fn size(self) -> String { format!("{}x{}",self.width,self.height) }
}
fn local_input(path: &Path) -> Result<PathBuf> {
    let p=fs::canonicalize(path)?;
    if !fs::metadata(&p)?.is_file() { return Err("input must be a regular local file".into()); }
    Ok(p)
}
fn demuxer(path: &Path) -> Result<&'static str> {
    match path.extension().and_then(OsStr::to_str).map(str::to_ascii_lowercase).as_deref() {
        Some("mp4"|"mov"|"m4v") => Ok("mov"),
        Some("webm"|"mkv") => Ok("matroska"),
        _ => Err("supported source containers: MP4, MOV, M4V, WebM, MKV".into()),
    }
}
fn ffmpeg() -> Command {
    let mut c=Command::new("ffmpeg");
    c.args(["-hide_banner","-nostdin","-v","error","-xerror","-max_alloc","268435456"]);
    c.stdin(Stdio::null()).stderr(Stdio::inherit());
    c
}
fn input(c:&mut Command,kind:&str,path:&Path) {
    c.args(["-protocol_whitelist","file,pipe","-f",kind,"-i"]).arg(path);
}
/// Open the destination exclusively; stream codec output directly to disk.
/// Preserve existing files even if the encoder is unavailable.
fn run_to_new_file(mut c:Command,out:&Path)->Result<()> {
    let file=OpenOptions::new().write(true).create_new(true).open(out)?;
    c.stdout(Stdio::from(file));
    let result=c.status();
    // Release the parent-side handle before deleting failed output on Windows.
    drop(c);
    match result {
        Ok(s) if s.success() => {
            let file=File::open(out)?;
            if file.metadata()?.len()==0 {drop(file);let _=fs::remove_file(out);return Err("codec produced no output".into())}
            Ok(())
        }
        Ok(s) => {let _=fs::remove_file(out);Err(format!("FFmpeg failed: {s}").into())}
        Err(e) => {let _=fs::remove_file(out);Err(io::Error::new(e.kind(),format!("could not run local FFmpeg: {e}")).into())}
    }
}
pub fn decode_video(source:&Path,out:&Path,spec:VideoSpec,start:f64,max_frames:u64)->Result<u64>{
    let frame_bytes=spec.validate()?;
    if !start.is_finite()||start<0.0||start>86400.0||max_frames==0||max_frames>MAX_FRAMES{return Err("invalid decode range".into())}
    let source=local_input(source)?;
    let mut c=ffmpeg();
    input(&mut c,demuxer(&source)?,&source);
    c.args(["-ss",&format!("{start:.6}"),"-map","0:v:0","-an","-sn","-dn",
        "-vf",&format!("fps={},scale={}:{}:flags=bicubic,setsar=1",spec.fps,spec.width,spec.height),
        "-frames:v",&max_frames.to_string(),"-pix_fmt","rgba","-threads","2","-f","rawvideo","pipe:1"]);
    run_to_new_file(c,out)?;
    let bytes=fs::metadata(out)?.len();
    if bytes%frame_bytes as u64!=0||bytes==0||bytes/frame_bytes as u64>max_frames{let _=fs::remove_file(out);return Err("decoder returned incomplete or excessive frames".into())}
    Ok(bytes/frame_bytes as u64)
}
pub fn decode_audio(source:&Path,out:&Path,start:f64,seconds:f64)->Result<()>{
    if !start.is_finite()||start<0.0||start>86400.0||!seconds.is_finite()||seconds<=0.0||seconds>3600.0{return Err("invalid audio range".into())}
    let source=local_input(source)?;
    let mut c=ffmpeg();input(&mut c,demuxer(&source)?,&source);
    // Raw interleaved stereo PCM, 48 kHz, signed little-endian 16-bit.
    c.args(["-ss",&format!("{start:.6}"),"-t",&format!("{seconds:.6}"),"-map","0:a:0","-vn","-sn","-dn","-ac","2","-ar","48000","-c:a","pcm_s16le","-f","s16le","pipe:1"]);
    run_to_new_file(c,out)
}
pub fn encode_video(raw:&Path,out:&Path,spec:VideoSpec,format:Format,audio:Option<&Path>)->Result<u64>{
    let frame_bytes=spec.validate()? as u64;
    if spec.width%2!=0||spec.height%2!=0{return Err("encoded dimensions must be even for YUV420".into())}
    let raw=local_input(raw)?;let bytes=fs::metadata(&raw)?.len();
    if bytes==0||bytes%frame_bytes!=0||bytes/frame_bytes>MAX_FRAMES{return Err("invalid raw RGBA frame count".into())}
    let frames=bytes/frame_bytes;
    let duration=format!("{:.9}",frames as f64/spec.fps as f64);
    let mut c=ffmpeg();
    c.args(["-protocol_whitelist","file,pipe","-f","rawvideo","-pixel_format","rgba","-video_size",&spec.size(),"-framerate",&spec.fps.to_string(),"-i"]).arg(&raw);
    if let Some(audio)=audio {
        let audio=local_input(audio)?;
        input(&mut c,"wav",&audio);
    }
    c.args(["-map","0:v:0","-sn","-dn","-map_metadata","-1","-map_chapters","-1","-pix_fmt","yuv420p","-threads","2"]);
    if audio.is_some(){c.args(["-map","1:a:0","-af",&format!("apad,atrim=duration={duration}"),"-ar","48000","-ac","2"]);}
    else{c.arg("-an");}
    match format {
        Format::Mp4=>{
            c.args(["-c:v","libx264","-preset","veryfast","-crf","20","-bf","0"]);
            if audio.is_some(){c.args(["-c:a","aac","-b:a","192k"]);}
            // Fragmented MP4 supports nonseekable pipe output.
            c.args(["-movflags","+frag_keyframe+empty_moov+default_base_moof","-f","mp4"]);
        }
        Format::Webm=>{
            c.args(["-c:v","libvpx-vp9","-b:v","0","-crf","30","-deadline","good","-cpu-used","4"]);
            if audio.is_some(){c.args(["-c:a","libopus","-b:a","128k"]);}
            c.args(["-f","webm"]);
        }
    }
    c.args(["-t",&duration,"pipe:1"]);
    run_to_new_file(c,out)?;
    Ok(frames)
}
fn number<T:std::str::FromStr>(s:&OsStr)->Result<T>{let value=s.to_str().ok_or("non-UTF8 number")?;value.parse().map_err(|_|"invalid number".into())}
fn spec(args:&[OsString])->Result<VideoSpec>{Ok(VideoSpec{width:number(&args[0])?,height:number(&args[1])?,fps:number(&args[2])?})}
pub fn dispatch(args:&[OsString])->Option<Result<()>>{
    let command=args.first()?.to_str()?;
    if !matches!(command,"decode-video"|"decode-audio"|"encode-video"){return None}
    Some((|| match command {
        "decode-video" if args.len()==8 => {
            let frames=decode_video(Path::new(&args[6]),Path::new(&args[7]),spec(&args[1..4])?,number(&args[4])?,number(&args[5])?)?;
            println!("decoded_frames={frames}");Ok(())
        }
        "decode-audio" if args.len()==5 => {
            decode_audio(Path::new(&args[3]),Path::new(&args[4]),number(&args[1])?,number(&args[2])?)?;
            println!("audio_format=s16le,48000,2");Ok(())
        }
        "encode-video" if args.len()==7||args.len()==8 => {
            let frames=encode_video(Path::new(&args[5]),Path::new(&args[6]),spec(&args[1..4])?,Format::parse(&args[4])?,args.get(7).map(Path::new))?;
            println!("encoded_frames={frames}");Ok(())
        }
        _=>Err("usage: decode-video WIDTH HEIGHT FPS START_SECONDS MAX_FRAMES INPUT OUTPUT.rgba | decode-audio START_SECONDS DURATION_SECONDS INPUT OUTPUT.pcm | encode-video WIDTH HEIGHT FPS mp4|webm INPUT.rgba OUTPUT [AUDIO.wav]".into()),
    })())
}
