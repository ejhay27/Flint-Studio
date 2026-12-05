use flint_core::codec::{decode_video,decode_audio,encode_video,Format,VideoSpec};
use std::{fs,io::Write,process::Command,time::{SystemTime,UNIX_EPOCH}};
#[test]
fn native_codec_round_trip() {
    if std::env::var("FLINT_CODEC_TEST").as_deref()!=Ok("1"){eprintln!("Set FLINT_CODEC_TEST=1 to require installed FFmpeg");return;}
    let tmp=std::env::temp_dir().join(format!("flint-codec-{}-{}",std::process::id(),SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));
    fs::create_dir(&tmp).unwrap();
    let raw=tmp.join("input.rgba");let wav=tmp.join("audio.wav");
    let mut file=fs::File::create(&raw).unwrap();
    for i in 0..8{let pixels=[i*30,80,150,255].repeat(64*48);file.write_all(&pixels).unwrap();}
    drop(file);
    let data_len=48_000u32*4/4;
    let mut audio=fs::File::create(&wav).unwrap();
    audio.write_all(b"RIFF").unwrap();audio.write_all(&(36+data_len).to_le_bytes()).unwrap();
    audio.write_all(b"WAVEfmt ").unwrap();audio.write_all(&16u32.to_le_bytes()).unwrap();
    audio.write_all(&1u16.to_le_bytes()).unwrap();audio.write_all(&2u16.to_le_bytes()).unwrap();
    audio.write_all(&48000u32.to_le_bytes()).unwrap();audio.write_all(&192000u32.to_le_bytes()).unwrap();
    audio.write_all(&4u16.to_le_bytes()).unwrap();audio.write_all(&16u16.to_le_bytes()).unwrap();
    audio.write_all(b"data").unwrap();audio.write_all(&data_len.to_le_bytes()).unwrap();
    audio.write_all(&vec![0;data_len as usize]).unwrap();drop(audio);
    let spec=VideoSpec{width:64,height:48,fps:8};
    for (format,ext,codec,audio_codec) in [(Format::Mp4,"mp4","h264","aac"),(Format::Webm,"webm","vp9","opus")] {
        let out=tmp.join(format!("encoded.{ext}"));
        assert_eq!(encode_video(&raw,&out,spec,format,Some(&wav)).unwrap(),8);
        let probe=Command::new("ffprobe").args(["-v","error","-show_entries","stream=codec_name","-of","csv=p=0"]).arg(&out).output().unwrap();
        assert!(probe.status.success());
        let codecs=String::from_utf8_lossy(&probe.stdout);
        assert!(codecs.lines().any(|c|c==codec));assert!(codecs.lines().any(|c|c==audio_codec));
        let decoded=tmp.join(format!("decoded-{ext}.rgba"));
        assert_eq!(decode_video(&out,&decoded,spec,0.0,8).unwrap(),8);
        let decoded_bytes=fs::read(decoded).unwrap();
        assert_eq!(decoded_bytes.len(),64*48*4*8);
        assert!(decoded_bytes[0]<25);assert!(decoded_bytes[7*64*48*4]>180);
        let pcm=tmp.join(format!("decoded-{ext}.pcm"));
        decode_audio(&out,&pcm,0.0,1.0).unwrap();
        let pcm_len=fs::metadata(pcm).unwrap().len();
        assert!(pcm_len>=180000&&pcm_len<=192000,"PCM length {pcm_len}");
        let original=fs::read(&out).unwrap();
        assert!(encode_video(&raw,&out,spec,format,None).is_err());
        assert_eq!(fs::read(&out).unwrap(),original);
    }
    let bad=tmp.join("broken.rgba");fs::write(&bad,[1,2,3]).unwrap();
    let never=tmp.join("invalid.mp4");assert!(encode_video(&bad,&never,spec,Format::Mp4,None).is_err());assert!(!never.exists());
    fs::remove_dir_all(tmp).unwrap();
}
