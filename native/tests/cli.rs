use std::{fs, process::Command, time::{SystemTime, UNIX_EPOCH}};
#[test]
fn cli_averages_raw_frames_and_never_overwrites() {
    let temp = std::env::temp_dir().join(format!("flint-cli-{}-{}", std::process::id(), SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));
    fs::create_dir(&temp).unwrap();
    let a = temp.join("a.rgba");
    let b = temp.join("b.rgba");
    let out = temp.join("out.rgba");
    fs::write(&a, [0,0,0,255]).unwrap();
    fs::write(&b, [255,255,255,255]).unwrap();
    let execute = || Command::new(env!("CARGO_BIN_EXE_flint-core")).args(["shutter","1","1"]).arg(&out).arg(&a).arg(&b).output().unwrap();
    assert!(execute().status.success());
    assert_eq!(fs::read(&out).unwrap(), [188,188,188,255]);
    assert!(!execute().status.success());
    assert_eq!(fs::read(&out).unwrap(), [188,188,188,255]);
    fs::remove_file(&out).unwrap();
    fs::write(&b, [255,255,255]).unwrap();
    assert!(!execute().status.success());
    assert!(!out.exists());
    fs::remove_dir_all(temp).unwrap();
}
