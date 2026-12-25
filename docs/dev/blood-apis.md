# Blood v0.0.22 Verified API Signatures (Generated)

Generated via `blood map --sig` in this workspace. Do NOT guess signatures.

## `std.sys.Fs*`
```text
std/sys/fs.blood:
  pub shareable service std.sys.Fs default std.sys.SystemFs
  pub fn std.sys.Fs.close_quiet(move fd: std.os.Fd) needs { std.sys.Fs }
  pub fn std.sys.Fs.copy_file(from: str, to: str) -> u64 needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.create_dir(path: str) needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.create_dir_os(path: std.path.OsPath) needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.lstat(path: str) -> std.sys.Stat needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.open_os(path: std.path.OsPath, how: std.sys.OpenHow) -> std.os.Fd needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_exact_at(fd: std.os.Fd, at: u64, len: u64) -> Vec<u8> needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_os(path: std.path.OsPath) -> std.Vec<u8> needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_regular_bounded(path: str, max_bytes: u64) -> std.bytes.Bytes needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_regular_bounded_fd(fd: std.os.Fd, max_bytes: u64) -> std.bytes.Bytes needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_regular_bounded_nofollow(path: str, max_bytes: u64) -> std.bytes.Bytes needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.read_text_os(path: std.path.OsPath) -> str needs { std.sys.Fs } fails { std.sys.IoError, std.Malformed }
  pub fn std.sys.Fs.with_lock<R>(path: str, mode: std.os.FlockMode, f: || -> R from { f } fails E) -> R needs { std.sys.Fs } fails { std.sys.IoError, E }
  pub fn std.sys.Fs.write_atomic(path: str, bytes: [u8]) needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.write_atomic_os(path: std.path.OsPath, bytes: [u8]) needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.write_durable(path: str, bytes: [u8], mode: std.os.SyncMode) needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn std.sys.Fs.write_durable_os(path: std.path.OsPath, bytes: [u8], mode: std.os.SyncMode) needs { std.sys.Fs } fails { std.sys.IoError }
std/sys/fs/os.blood:
  pub shareable extern service std.sys.FsSys
std/test.blood:
  pub layer std.sys.Fs.Empty: std.sys.Fs
```

## `std.sys.Process*`
```text
std/sys.blood:
  pub shareable service std.sys.Process default std.sys.SystemProcess
std/sys/process.blood:
  pub layer std.sys.Process.Test: std.sys.Process
  pub fn std.sys.Process.run(cmd: std.sys.Command) -> std.sys.Output from {} needs { std.sys.Process } fails { std.sys.IoError, std.sys.Nonzero }
```

## `std.sys.command`
```text
std/sys.blood:
  pub struct std.sys.Command
  pub fn std.sys.Command.win_shell(comspec: str, raw: str) -> std.sys.Command
  pub fn std.sys.command(program: str) -> std.sys.Command
```

## `std.sys.arg`
```text
std/sys.blood:
  pub fn std.sys.arg(mut cmd: std.sys.Command, a: str)
```

## `std.sys.in_dir`
```text
std/sys.blood:
  pub fn std.sys.in_dir(mut cmd: std.sys.Command, cwd: str)
```

## `std.sys.timeout`
```text
std/sys.blood:
  pub fn std.sys.timeout(mut cmd: std.sys.Command, ns: u64)
```

## `std.sys.run*`
```text
std/sys/process.blood:
  pub struct std.sys.RunBudget
  pub fn std.sys.run_argvs(argvs: Vec<Vec<str>>, width: u64) -> Vec<std.sys.Output> needs { std.sys.Process } fails { std.sys.IoError }
  pub fn std.sys.run_batch(cmds: Vec<std.sys.Command>, width: u64) -> Vec<std.sys.Output> needs { std.sys.Process } fails { std.sys.IoError }
  pub fn std.sys.run_batch_each( cmds: Vec<std.sys.Command>, width: u64, mut out: Vec<std.sys.Output>, mut progress: std.sys.BatchProgress, on_done: |std.sys.BatchProgress, std.sys.Output| -> bool, ) -> Option<std.sys.IoError> needs { std.sys.Process }
  pub fn std.sys.run_bytes_batch(cmds: Vec<std.sys.RawCommand>, width: u64) -> Vec<std.sys.BytesOutput> needs { std.sys.Process } fails { std.sys.IoError }
  pub fn std.sys.run_capture_batch(window: Vec<std.sys.Command>, width: u64) -> Vec<std.sys.BytesOutput> needs { std.sys.Process } fails { std.sys.IoError }
  pub fn std.sys.run_prepared_batch( cmds: Vec<std.sys.Command>, width: u64, launch: |std.sys.Command, std.sys.SigSet| -> Result<std.sys.Child, std.sys.IoError>, ) -> Vec<std.sys.BytesOutput> needs { std.sys.Process } fails { std.sys.IoError }
std/sys/process/capture/read_pipe.blood:
  pub fn std.sys.run_raw_inherit(cmd: std.sys.RawCommand, opts: std.sys.SpawnOptions) -> std.sys.Exit needs { std.sys.Process } fails { std.sys.IoError }
std/sys/process/spawn.blood:
  pub fn std.sys.run_bytes(cmd: std.sys.Command, limit: u64) -> std.sys.BytesOutput needs { std.sys.Process } fails { std.sys.IoError }
```

## `std.sys.OpenHow*`
```text
std/sys/fs.blood:
  pub enum std.sys.OpenHow
```

## `std.sys.Stdio*`
```text
std/sys/host.blood:
  pub shareable service std.sys.Stdio default std.sys.SystemStdio
  pub fn std.sys.Stdio.read_all_bytes(cap: u64) -> std.bytes.Bytes needs { std.sys.Stdio } fails { std.sys.IoError }
  pub fn std.sys.Stdio.stdin_stat() -> Option<std.sys.Stat> needs { std.sys.Fs }
  pub fn std.sys.Stdio.write_out_or_broken_pipe(bytes: [u8]) -> bool needs { std.sys.Stdio } fails { std.sys.IoError }
std/test/layers.blood:
  pub layer std.sys.Stdio.BrokenPipe: std.sys.Stdio
  pub layer std.sys.Stdio.Capture: std.sys.Stdio, std.sys.Stdio.CaptureControl
  pub fn std.sys.Stdio.Capture.clear_stderr() needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.clear_stdout() needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.feed(bytes: [u8]) needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.feed_text(s: str) needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.set_tty(on: bool) needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.stderr_bytes() -> Vec<u8> needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.stderr_text() -> str needs { std.sys.Stdio.CaptureControl } fails { std.Malformed }
  pub fn std.sys.Stdio.Capture.stdin_left() -> u64 needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.stdout_bytes() -> Vec<u8> needs { std.sys.Stdio.CaptureControl }
  pub fn std.sys.Stdio.Capture.stdout_text() -> str needs { std.sys.Stdio.CaptureControl } fails { std.Malformed }
  pub shareable service std.sys.Stdio.CaptureControl
  pub layer std.sys.Stdio.Full: std.sys.Stdio
  pub layer std.sys.Stdio.Null: std.sys.Stdio
```

## `std.sys.Env*`
```text
std/sys/env.blood:
  pub layer std.sys.Env.Empty: std.sys.Env
  pub layer std.sys.Env.Fixed(move map: std.sys.EnvMap): std.sys.Env
  pub layer std.sys.Env.Overlay(move patch: std.sys.EnvPatch): std.sys.Env needs { std.sys.Env }
  pub fn std.sys.Env.snapshot() -> std.sys.EnvMap needs { std.sys.Env }
  pub fn std.sys.Env.var_non_empty(name: str) -> std.Option<str> needs { std.sys.Env }
  pub fn std.sys.Env.var_strict(name: str) -> std.Option<str> needs { std.sys.Env } fails { std.Malformed }
  pub fn std.sys.Env.vars() -> Vec<(str, str)> needs { std.sys.Env }
  pub enum std.sys.EnvCase
  pub fn std.sys.EnvCase.host() -> std.sys.EnvCase
  pub struct std.sys.EnvEntryBytes
  pub struct std.sys.EnvMap
  pub fn std.sys.EnvMap.apply(move m: std.sys.EnvMap, patch: std.sys.EnvPatch) -> std.sys.EnvMap
  pub fn std.sys.EnvMap.case_mode(m: std.sys.EnvMap) -> std.sys.EnvCase
  pub fn std.sys.EnvMap.empty() -> std.sys.EnvMap
  pub fn std.sys.EnvMap.empty_in(case_mode: std.sys.EnvCase) -> std.sys.EnvMap
  pub fn std.sys.EnvMap.entries_bytes(m: std.sys.EnvMap) -> Vec<std.sys.EnvEntryBytes>
  pub fn std.sys.EnvMap.from(pairs: [(str, str)]) -> std.sys.EnvMap fails { std.Malformed }
  pub fn std.sys.EnvMap.from_entries_in( case_mode: std.sys.EnvCase, move entries: Vec<std.sys.EnvEntryBytes>, ) -> std.sys.EnvMap fails { std.Malformed }
  pub fn std.sys.EnvMap.from_in( case_mode: std.sys.EnvCase, pairs: [(str, str)], ) -> std.sys.EnvMap fails { std.Malformed }
  pub fn std.sys.EnvMap.get(m: std.sys.EnvMap, name: str) -> Option<str>
  pub fn std.sys.EnvMap.get_bytes(m: std.sys.EnvMap, name: str) -> Option<std.bytes.Bytes>
  pub fn std.sys.EnvMap.is_empty(m: std.sys.EnvMap) -> bool
  pub fn std.sys.EnvMap.len(m: std.sys.EnvMap) -> u64
  pub fn std.sys.EnvMap.set( move m: std.sys.EnvMap, key: str, value: str, ) -> std.sys.EnvMap fails { std.Malformed }
  pub fn std.sys.EnvMap.set_bytes( move m: std.sys.EnvMap, key: [u8], value: [u8], ) -> std.sys.EnvMap fails { std.Malformed }
  pub fn std.sys.EnvMap.unset(move m: std.sys.EnvMap, key: str) -> std.sys.EnvMap
  pub struct std.sys.EnvPatch
  pub fn std.sys.EnvPatch.is_empty(p: std.sys.EnvPatch) -> bool
  pub fn std.sys.EnvPatch.len(p: std.sys.EnvPatch) -> u64
  pub fn std.sys.EnvPatch.new() -> std.sys.EnvPatch
  pub fn std.sys.EnvPatch.set( move p: std.sys.EnvPatch, key: str, value: str, ) -> std.sys.EnvPatch fails { std.Malformed }
  pub fn std.sys.EnvPatch.set_bytes( move p: std.sys.EnvPatch, key: [u8], value: [u8], ) -> std.sys.EnvPatch fails { std.Malformed }
  pub fn std.sys.EnvPatch.unset(move p: std.sys.EnvPatch, key: str) -> std.sys.EnvPatch
  pub fn std.sys.EnvPatch.unset_all(move p: std.sys.EnvPatch, keys: [str]) -> std.sys.EnvPatch
std/sys/host.blood:
  pub service std.sys.Env default std.sys.SystemEnv
  pub layer std.sys.Env.Snapshot: std.sys.Env
  pub extern service std.sys.EnvSys
  pub fn std.sys.env_knob(suffix: str) -> std.Option<str> needs { std.sys.Env }
std/test/layers.blood:
  pub layer std.sys.Env.Test: std.sys.Env, std.sys.Env.TestControl
  pub fn std.sys.Env.Test.clear_args() needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.push_arg(a: str) needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.push_arg_bytes(a: [u8]) needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.set(name: str, value: str) needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.set_bytes( name: str, value: [u8], ) needs { std.sys.Env.TestControl } fails { std.Malformed }
  pub fn std.sys.Env.Test.set_hostname(h: str) needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.unset(name: str) needs { std.sys.Env.TestControl }
  pub fn std.sys.Env.Test.var_count() -> u64 needs { std.sys.Env.TestControl }
  pub shareable service std.sys.Env.TestControl
```

## `std.sys.Clock*`
```text
std/sys.blood:
  pub shareable service std.sys.Clock default std.sys.Clock.Live
  pub layer std.sys.Clock.Live: std.sys.Clock
std/test/layers.blood:
  pub layer std.sys.Clock.Fixed: std.sys.Clock
  pub layer std.sys.Clock.Test: std.sys.Clock, std.sys.Clock.TestControl
  pub fn std.sys.Clock.Test.advance(d: std.time.Duration) needs { std.sys.Clock.TestControl }
  pub fn std.sys.Clock.Test.reading() -> u64 needs { std.sys.Clock.TestControl }
  pub fn std.sys.Clock.Test.reset() needs { std.sys.Clock.TestControl }
  pub fn std.sys.Clock.Test.set_step(d: std.time.Duration) needs { std.sys.Clock.TestControl }
  pub shareable service std.sys.Clock.TestControl
```

## `std.sys.open*`
```text
std/sys/fs.blood:
  pub enum std.sys.OpenHow
  pub fn std.sys.open_flags(how: std.sys.OpenHow) -> i32
```

## `std.tasks.par_*`
```text
std/tasks.blood:
  pub fn par_for<T>(items: [T], f: |T| -> () from {}) needs { Tasks }
  pub fn par_for_chunks_mut<T: std.Portable>(mut items: [T], chunk_len: u64, f: |u64, mut [T]| -> () from {}) needs { Tasks }
  pub fn par_map<T: ?Discard, U>(items: [T], f: |T| -> U from {}) -> Vec<U> needs { Tasks }
  pub fn par_map_dynamic<T: std.Shareable, U: std.Portable>(items: [T], chunk_len: u64, f: |T| -> U from {}) -> Vec<U> needs { Tasks }
```

## `std.tasks.parallel_for`
```text
std/tasks.blood:
  pub fn parallel_for(workers: u64, f: |u64| -> () from {}) needs { Tasks }
```

## `std.tasks.run_workers`
```text
std/tasks.blood:
  pub fn run_workers<T>(workers: u64, run_one: |u64| -> T from {}) -> Vec<T> needs { Tasks }
```

## `std.tasks.PoolTasks`
```text
std/tasks.blood:
  pub layer PoolTasks: Tasks
```

## `std.tasks.sleep`
```text
std/tasks.blood:
  pub fn sleep(d: std.time.Duration) needs { Tasks } fails { Cancelled }
```

## `std.tasks.Cancel*`
```text
std/tasks.blood:
  pub struct CancelSource
  pub fn CancelSource.cancel(s: CancelSource)
  pub fn CancelSource.close(move s: CancelSource)
  pub fn CancelSource.is_cancelled(s: CancelSource) -> bool
  pub fn CancelSource.new() -> CancelSource
  pub fn CancelSource.share(s: CancelSource) -> CancelSource
  pub fn CancelSource.token(s: CancelSource) -> CancelToken from { s }
  pub struct CancelToken
  pub fn CancelToken.cancel(tok: CancelToken) needs { Tasks }
  pub fn CancelToken.is_cancelled(tok: CancelToken) -> bool needs { Tasks }
  pub fn CancelToken.wait(tok: CancelToken) needs { Tasks }
  pub fn CancelToken.wait_timeout(tok: CancelToken, timeout_ns: u64) -> bool needs { Tasks }
  pub struct CancelWaitNode
  pub struct Cancelled
```

## `std.json.*`
```text
std/json.blood:
  pub struct std.json.Attrs
  pub struct std.json.Bad
  pub fn std.json.Bad.format(b: std.json.Bad) -> str
  pub fn std.json.Bad.format_in(b: std.json.Bad, src: [u8]) -> str
  pub fn std.json.Bad.location(b: std.json.Bad, src: [u8]) -> std.json.Location
  pub fn std.json.Bad.offset(b: std.json.Bad) -> u64
  pub fn std.json.Bad.path(b: std.json.Bad) -> Option<str>
  impl std.Eq for std.json.Bad
  impl std.Eq for std.json.Location
  impl std.Eq for std.json.Token
  pub struct std.json.Location
  impl std.Show for std.json.Bad
  impl std.Show for std.json.Location
  impl std.Show for std.json.Token
  pub enum std.json.Token
  pub fn std.json.decode<T: std.Json>(text: str) -> T fails { std.json.Bad }
  pub fn std.json.decode_bytes<T: std.Json>(bytes: [u8]) -> T fails { std.json.Bad }
  pub fn std.json.encode<T: std.Json>(x: T) -> str
  pub fn std.json.get_str(bytes: [u8], mut at: u64) -> str fails { std.json.Bad }
  pub fn std.json.get_str_bytes(bytes: [u8], mut at: u64) -> std.bytes.Bytes fails { std.json.Bad }
  pub fn std.json.skip_unit_variant(bytes: [u8], mut at: u64, depth: u64, name: str) fails { std.json.Bad }
std/json/cursor.blood:
  pub struct std.json.Cursor
  pub fn std.json.Cursor.as_bool(c: std.json.Cursor) -> bool fails { std.json.Bad }
  pub fn std.json.Cursor.as_f64(c: std.json.Cursor) -> f64 fails { std.json.Bad }
  pub fn std.json.Cursor.as_i64(c: std.json.Cursor) -> i64 fails { std.json.Bad }
  pub fn std.json.Cursor.as_null(c: std.json.Cursor) fails { std.json.Bad }
  pub fn std.json.Cursor.as_str(c: std.json.Cursor) -> str fails { std.json.Bad }
  pub fn std.json.Cursor.as_str_raw(c: std.json.Cursor) -> [u8] fails { std.json.Bad }
  pub fn std.json.Cursor.as_u64(c: std.json.Cursor) -> u64 fails { std.json.Bad }
  pub fn std.json.Cursor.at_end(c: std.json.Cursor) -> bool
  pub fn std.json.Cursor.bool_or(c: std.json.Cursor, key: str, fallback: bool) -> bool fails { std.json.Bad }
  pub fn std.json.Cursor.decode<T: std.Json>(c: std.json.Cursor) -> T fails { std.json.Bad }
  pub fn std.json.Cursor.f64_or(c: std.json.Cursor, key: str, fallback: f64) -> f64 fails { std.json.Bad }
  pub fn std.json.Cursor.field(c: std.json.Cursor, key: str) -> std.json.Cursor fails { std.json.Bad }
  pub fn std.json.Cursor.get_field(c: std.json.Cursor, key: str) -> Option<std.json.Cursor> fails { std.json.Bad }
  pub fn std.json.Cursor.i64_or(c: std.json.Cursor, key: str, fallback: i64) -> i64 fails { std.json.Bad }
  pub fn std.json.Cursor.index(c: std.json.Cursor, i: u64) -> std.json.Cursor fails { std.json.Bad }
  pub fn std.json.Cursor.kind(c: std.json.Cursor) -> std.json.Kind fails { std.json.Bad }
  pub fn std.json.Cursor.new(src: [u8]) -> std.json.Cursor
  pub fn std.json.Cursor.next_doc(mut c: std.json.Cursor) -> Option<std.json.Cursor> fails { std.json.Bad }
  pub fn std.json.Cursor.next_elem(mut c: std.json.Cursor) -> Option<std.json.Cursor> fails { std.json.Bad }
  pub fn std.json.Cursor.next_field(mut c: std.json.Cursor) -> Option<std.json.Field> fails { std.json.Bad }
  pub fn std.json.Cursor.offset(c: std.json.Cursor) -> u64
  pub fn std.json.Cursor.opt_bool(c: std.json.Cursor, key: str) -> Option<bool> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_f64(c: std.json.Cursor, key: str) -> Option<f64> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_field(c: std.json.Cursor, key: str) -> Option<std.json.Cursor> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_i64(c: std.json.Cursor, key: str) -> Option<i64> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_str(c: std.json.Cursor, key: str) -> Option<str> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_str_raw(c: std.json.Cursor, key: str) -> Option<[u8]> fails { std.json.Bad }
  pub fn std.json.Cursor.opt_u64(c: std.json.Cursor, key: str) -> Option<u64> fails { std.json.Bad }
  pub fn std.json.Cursor.raw(c: std.json.Cursor) -> [u8] fails { std.json.Bad }
  pub fn std.json.Cursor.skip_value(mut c: std.json.Cursor) fails { std.json.Bad }
  pub fn std.json.Cursor.str_or(c: std.json.Cursor, key: str, fallback: str) -> str fails { std.json.Bad }
  pub fn std.json.Cursor.to_pull(c: std.json.Cursor) -> std.json.Pull fails { std.json.Bad }
  pub fn std.json.Cursor.u64_or(c: std.json.Cursor, key: str, fallback: u64) -> u64 fails { std.json.Bad }
  impl std.Eq for std.json.Kind
  pub struct std.json.Field
  pub fn std.json.Field.key_eq(f: std.json.Field, want: str) -> bool
```

## `std.compress.gzip*`
```text
std/compress/gzip.blood:
  pub struct Bits
  pub fn Bits.empty() -> Bits
  pub const DEFAULT_MAX_OUT: u64
  pub struct Decoder
  pub fn Decoder.bytes_out(d: Decoder) -> u64
  pub fn Decoder.finish(mut d: Decoder, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn Decoder.finish_bounded(mut d: Decoder, max_step: u64, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn Decoder.is_finished(d: Decoder) -> bool
  pub fn Decoder.members(d: Decoder) -> u64
  pub fn Decoder.new() -> Decoder
  pub fn Decoder.push_bounded(mut d: Decoder, chunk: [u8], max_step_out: u64, mut out: Vec<u8>) -> (u64, u64) fails { Error }
  pub fn Decoder.staged_input(d: Decoder) -> u64
  pub fn Decoder.with_options(opts: Options) -> Decoder
  pub const EMIT_HIGH: u64
  impl Eq for std.compress.gzip.Bits
  impl Eq for std.compress.gzip.Error
  impl Eq for std.compress.gzip.Options
  impl Eq for std.compress.gzip.Phase
  pub enum Error
  pub struct Options
  pub fn Options.standard() -> Options
  pub enum Phase
  pub const READ_CHUNK: u64
  pub const ROOT_BITS: u64
  pub struct Reader
  pub fn Reader.bytes_out(r: Reader) -> u64
  pub fn Reader.next(mut r: Reader, mut out: Vec<u8>, max_step: u64) -> Option<u64> needs { std.os.Libc } fails { std.os.Errno, Error }
  pub fn Reader.open(move fd: std.os.BorrowedFd) -> Reader
  pub fn Reader.with_options(move fd: std.os.BorrowedFd, opts: Options) -> Reader
  impl Show for std.compress.gzip.Bits
  impl Show for std.compress.gzip.Error
  impl Show for std.compress.gzip.Options
  impl Show for std.compress.gzip.Phase
  pub const WINDOW: u64
  pub fn compress(input: [u8]) -> Vec<u8>
  pub fn compress_into(input: [u8], mut out: Vec<u8>) -> u64
  pub fn compress_level(input: [u8], level: u8) -> Vec<u8>
  pub fn compress_level_into(input: [u8], level: u8, mut out: Vec<u8>) -> u64
  pub fn compress_level_with_scratch_into(input: [u8], level: u8, mut scratch: std.compress.deflate.CompressScratch, mut out: Vec<u8>) -> u64
  pub fn compress_with_scratch_into(input: [u8], mut scratch: std.compress.deflate.CompressScratch, mut out: Vec<u8>) -> u64
  pub fn decompress_fd(move fd: std.os.BorrowedFd, max_out: u64, sink: |[u8]| -> bool) -> u64 needs { std.os.Libc } fails { std.os.Errno, Error }
std/compress/gzip/huffman.blood:
  pub struct Huffman
std/compress/gzip/oneshot.blood:
  pub fn decompress(input: [u8], max_out: u64) -> Vec<u8> fails { Error }
  pub fn decompress_into(input: [u8], max_out: u64, mut out: Vec<u8>) -> u64 fails { Error }
```

## `std.compress.deflate*`
```text
std/compress/deflate.blood:
  pub const BLOCK: u64
  pub struct Bits
  pub const CHAIN: u64
  pub const DEFAULT_MAX_BLOCKS: u64
  pub const DEFAULT_MAX_OUT: u64
  impl Eq for std.compress.deflate.Error
  impl Eq for std.compress.deflate.Options
  pub enum Error
  pub struct Inflated
  pub struct Options
  pub fn Options.default() -> Options
  impl Show for std.compress.deflate.Error
  impl Show for std.compress.deflate.Options
  pub const WINDOW: u64
  pub fn adler32(bytes: [u8]) -> u32
  pub fn adler32_from(adler: u32, bytes: [u8]) -> u32
  pub fn deflate(input: [u8]) -> Vec<u8>
  pub fn deflate_into(input: [u8], mut out: Vec<u8>)
  pub fn deflate_level(input: [u8], level: u8) -> Vec<u8>
  pub fn deflate_level_into(input: [u8], level: u8, mut out: Vec<u8>)
  pub fn deflate_level_with_scratch_into(input: [u8], level: u8, mut scratch: CompressScratch, mut out: Vec<u8>) -> u64
  pub fn deflate_with_scratch_into(input: [u8], mut scratch: CompressScratch, mut out: Vec<u8>) -> u64
  pub fn deflate_zlib(input: [u8]) -> Vec<u8>
  pub fn deflate_zlib_into(input: [u8], mut out: Vec<u8>) -> u64
  pub fn deflate_zlib_level(input: [u8], level: u8) -> Vec<u8>
  pub fn deflate_zlib_level_into(input: [u8], level: u8, mut out: Vec<u8>) -> u64
  pub fn deflate_zlib_level_with_scratch_into(input: [u8], level: u8, mut scratch: CompressScratch, mut out: Vec<u8>) -> u64
  pub fn inflate(input: [u8], options: Options) -> Vec<u8> fails { Error }
  pub fn inflate_consumed(input: [u8], options: Options, max_window: u64) -> Inflated fails { Error }
  pub fn inflate_consumed_into(input: [u8], options: Options, max_window: u64, mut out: Vec<u8>) -> InflatedInto fails { Error }
  pub fn inflate_consumed_with_scratch_into( input: [u8], options: Options, max_window: u64, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> InflatedInto fails { Error }
  pub fn inflate_into(input: [u8], options: Options, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn inflate_into_exact(input: [u8], expected: u64, max_blocks: u64) -> Vec<u8> fails { Error }
  pub fn inflate_prefix_into( input: [u8], options: Options, max_window: u64, mut out: Vec<u8>, ) -> InflatePrefix fails { Error }
  pub fn inflate_prefix_with_scratch_into( input: [u8], options: Options, max_window: u64, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> InflatePrefix fails { Error }
  pub fn inflate_raw(input: [u8], max_out: u64) -> Vec<u8> fails { Error }
  pub fn inflate_with_scratch_into( input: [u8], options: Options, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> u64 fails { Error }
  pub fn inflate_zlib(input: [u8], options: Options) -> Vec<u8> fails { Error }
  pub fn inflate_zlib_consumed_into( input: [u8], options: Options, mut out: Vec<u8>, ) -> InflatedInto fails { Error }
  pub fn inflate_zlib_consumed_with_scratch_into( input: [u8], options: Options, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> InflatedInto fails { Error }
  pub fn inflate_zlib_into(input: [u8], options: Options, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn inflate_zlib_prefix_into( input: [u8], options: Options, mut out: Vec<u8>, ) -> InflatePrefix fails { Error }
  pub fn inflate_zlib_prefix_with_scratch_into( input: [u8], options: Options, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> InflatePrefix fails { Error }
  pub fn inflate_zlib_with_scratch_into( input: [u8], options: Options, mut scratch: InflateScratch, mut out: Vec<u8>, ) -> u64 fails { Error }
  pub fn stored_block_count(n: u64) -> u64
std/compress/deflate/encode/huff.blood:
  pub const CL_ORDER: [u8; 19]
  pub fn reverse_bits(code: u32, len: u64) -> u32
std/compress/deflate/encode/scratch.blood:
  pub struct BitWriter
  pub fn BitWriter.new() -> BitWriter
  pub struct CompressScratch
  pub fn CompressScratch.new() -> CompressScratch
  pub fn CompressScratch.reset(mut s: CompressScratch)
std/compress/deflate/inflate/compact.blood:
  pub struct InflateScratch
  pub fn InflateScratch.new() -> InflateScratch
  pub fn InflateScratch.reset(mut s: InflateScratch)
std/compress/deflate/inflate/prefix.blood:
```

## `std.compress.zstd*`
```text
std/compress/zstd.blood:
  pub const BLOCK_MAX: u64
  pub struct BlockHeader
  pub fn BlockHeader.wire_len(h: BlockHeader) -> u64
  pub enum BlockKind
  pub struct CompressScratch
  pub fn CompressScratch.new() -> CompressScratch
  pub const DEFAULT_MAX_OUT: u64
  pub const DICT_MAGIC: u32
  pub struct DecodeOptions
  pub fn DecodeOptions.standard() -> DecodeOptions
  pub fn DecodeOptions.strict_window(max_out: u64, max_window: u64) -> DecodeOptions
  pub struct DecompressScratch
  pub fn DecompressScratch.new() -> DecompressScratch
  pub struct Dict
  pub fn Dict.content(d: view Dict) -> [u8] from { d }
  pub fn Dict.id(d: Dict) -> u32
  pub fn Dict.parse(raw: [u8]) -> Dict fails { Error }
  pub fn Dict.raw_content(content: [u8]) -> Dict
  pub enum EncodeError
  pub struct EncodeOptions
  pub fn EncodeOptions.small() -> EncodeOptions
  pub fn EncodeOptions.standard() -> EncodeOptions
  impl Eq for std.compress.zstd.BlockHeader
  impl Eq for std.compress.zstd.BlockKind
  impl Eq for std.compress.zstd.DecodeOptions
  impl Eq for std.compress.zstd.EncodeError
  impl Eq for std.compress.zstd.EncodeOptions
  impl Eq for std.compress.zstd.Error
  impl Eq for std.compress.zstd.FrameHeaderInfo
  pub enum Error
  pub const FRAME_MAGIC: u64
  pub struct FrameHeaderInfo
  pub const MAX_DECODE_WINDOW: u64
  pub const MAX_DECODE_WINDOW_LOG: u64
  pub const MIN_WINDOW_LOG: u64
  pub const SKIPPABLE_MAGIC_MAX: u64
  pub const SKIPPABLE_MAGIC_MIN: u64
  impl Show for std.compress.zstd.BlockHeader
  impl Show for std.compress.zstd.BlockKind
  impl Show for std.compress.zstd.DecodeOptions
  impl Show for std.compress.zstd.EncodeError
  impl Show for std.compress.zstd.EncodeOptions
  impl Show for std.compress.zstd.Error
  impl Show for std.compress.zstd.FrameHeaderInfo
  pub fn is_skippable_magic(magic: u64) -> bool
std/compress/zstd/decode.blood:
  pub fn decompress(input: [u8], max_out: u64) -> Vec<u8> fails { Error }
  pub fn decompress_into(input: [u8], max_out: u64, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn decompress_with_dict(input: [u8], dict: Dict, max_out: u64) -> Vec<u8> fails { Error }
  pub fn decompress_with_scratch_into(input: [u8], max_out: u64, mut scratch: DecompressScratch, mut out: Vec<u8>) -> u64 fails { Error }
  pub fn frame_header_len(descriptor: u8) -> u64 fails { Error }
  pub fn inspect_frame_header(input: [u8]) -> FrameHeaderInfo fails { Error }
  pub fn parse_block_header(input: [u8], block_limit: u64) -> BlockHeader fails { Error }
  pub fn parse_frame_descriptor(input: [u8]) -> FrameHeaderInfo fails { Error }
  pub fn scan_frame(input: [u8]) -> (FrameHeaderInfo, u64) fails { Error }
std/compress/zstd/decode/stream.blood:
  pub struct Decoder
  pub fn Decoder.bytes_out(d: Decoder) -> u64
  pub fn Decoder.consume_pending(mut d: Decoder, n: u64) -> u64 fails { Error }
```

## `std.crypto.aes*`
```text
std/crypto/aes.blood:
  pub const AES128_KEY_LEN: u64
  pub const AES256_KEY_LEN: u64
  pub const AES_BLOCK_LEN: u64
std/crypto/aes_gcm.blood:
  pub const AES_GCM_MAX_AAD: u64
  pub const AES_GCM_MAX_LEN: u64
  pub struct AesGcmHoisted
  pub fn AesGcmHoisted.new() -> AesGcmHoisted
  pub fn AesGcmHoisted.seal_spans( h: AesGcmHoisted, nonce: [u8; 12], aad: [u8], s0: [u8], s1: [u8], s2: [u8], mut out: std.bytes.Bytes, ) fails { AeadError } requires (h.key.rounds == 10u8 || h.key.rounds == 14u8) && (h.powers == 1 || h.powers == 4 || h.powers == 8)
  pub fn AesGcmHoisted.zeroize(mut h: AesGcmHoisted)
  pub struct AesGcmKey
  pub fn AesGcmKey.has_hw(k: AesGcmKey) -> bool requires k.rounds == 10u8 || k.rounds == 14u8
  pub fn AesGcmKey.init_in_place(mut k: AesGcmKey, key: [u8]) fails { AeadError }
  pub fn AesGcmKey.is_wiped(k: AesGcmKey) -> bool
  pub fn AesGcmKey.new(key: [u8]) -> AesGcmKey fails { AeadError }
  pub fn AesGcmKey.open( k: AesGcmKey, nonce: [u8], aad: [u8], sealed: [u8], mut out: std.bytes.Bytes, ) fails { AeadError }
  pub fn AesGcmKey.planes_len(k: AesGcmKey) -> u64
  pub fn AesGcmKey.prepare_hoisted(k: AesGcmKey, mut h: AesGcmHoisted, powers: u64) requires (k.rounds == 10u8 || k.rounds == 14u8) && (powers == 1 || powers == 4 || powers == 8)
  pub fn AesGcmKey.rounds(k: AesGcmKey) -> u8
  pub fn AesGcmKey.seal( k: AesGcmKey, nonce: [u8], aad: [u8], plain: [u8], mut out: std.bytes.Bytes, ) fails { AeadError } requires k.rounds == 10u8 || k.rounds == 14u8
  pub fn AesGcmKey.seal_into( k: AesGcmKey, nonce: [u8; 12], aad: [u8], plain: [u8], mut out: [u8], ) fails { AeadError } requires (k.rounds == 10u8 || k.rounds == 14u8) && out.len >= 16 && out.len - 16 == plain.len
  pub fn AesGcmKey.seal_spans( k: AesGcmKey, nonce: [u8; 12], aad: [u8], s0: [u8], s1: [u8], s2: [u8], mut out: std.bytes.Bytes, ) fails { AeadError } requires k.rounds == 10u8 || k.rounds == 14u8
  pub fn AesGcmKey.wipe(mut k: AesGcmKey)
  pub fn aes_gcm_open( key: [u8], nonce: [u8], aad: [u8], sealed: [u8], mut out: std.bytes.Bytes, ) fails { AeadError }
  pub fn aes_gcm_seal( key: [u8], nonce: [u8], aad: [u8], plain: [u8], mut out: std.bytes.Bytes, ) fails { AeadError }
```

## `std.path.*`
```text
std/path.blood:
  impl std.Eq for std.path.PathFlavor
  impl std.Eq for std.path.WinLongPrefix
  impl std.Eq for std.path.WinPrefix
  impl std.Eq for std.path.WinPrefixKind
  pub const MAX_SYMLINKS: u64
  pub enum PathFlavor
  pub struct ResolveWalk
  pub const WIN_TEMP_VARS: [str; 3]
  pub enum WinLongPrefix
  pub struct WinPrefix
  pub enum WinPrefixKind
  pub fn extension_in(flavor: PathFlavor, p: str) -> str fails { std.NotFound }
  pub fn extension_view_in(flavor: PathFlavor, p: str) -> std.Option<view str>
  pub fn file_name_in(flavor: PathFlavor, p: str) -> str fails { std.NotFound }
  pub fn file_name_view_in(flavor: PathFlavor, p: str) -> std.Option<view str>
  pub fn has_win_prefix(p: str) -> bool
  pub fn host_flavor() -> PathFlavor
  pub fn is_abs_in(flavor: PathFlavor, p: str) -> bool
  pub fn is_fully_qualified_win(p: str) -> bool
  pub fn is_root_in(flavor: PathFlavor, p: str) -> bool
  pub fn is_sep_in(flavor: PathFlavor, c: u8) -> bool
  pub fn is_under_in(flavor: PathFlavor, path: str, dir: str) -> bool
  pub fn join_in(flavor: PathFlavor, base: str, child: str) -> str
  pub fn normalize(p: str) -> str
  pub fn normalize_in(flavor: PathFlavor, p: str) -> str
  pub fn parent_in(flavor: PathFlavor, p: str) -> str fails { std.NotFound }
  pub fn parent_view_in(flavor: PathFlavor, p: str) -> std.Option<view str>
  pub fn parse_win_prefix(b: [u8]) -> WinPrefix
  pub fn relative(base: str, path: str) -> str
  pub fn relative_in(flavor: PathFlavor, base: str, path: str) -> str
  pub fn resolve(path: str) -> str needs { std.sys.Fs } fails { std.sys.IoError }
  pub fn resolve_finish(w: ResolveWalk) -> str
  pub fn resolve_link( mut w: ResolveWalk, target: str, raw_path: str, ) fails { std.sys.IoError }
  pub fn resolve_next(mut w: ResolveWalk) -> std.Option<str>
  pub fn resolve_start(base: str, path: str) -> ResolveWalk
  pub fn resolve_start_in(flavor: PathFlavor, base: str, path: str) -> ResolveWalk
  pub fn split_paths(raw: str) -> std.Vec<str>
  pub fn split_paths_in(flavor: PathFlavor, raw: str) -> std.Vec<str>
  pub fn temp_base_of_in(flavor: PathFlavor, from_env: str) -> str
  pub fn trim_dir_in(flavor: PathFlavor, p: str) -> str
  pub fn win_has_parent_segment(b: [u8], wp: WinPrefix) -> bool
  pub fn win_is_verbatim_path(p: str) -> bool
  pub fn win_kind_is_verbatim(kind: WinPrefixKind) -> bool
  pub fn win_kind_seps_literal(kind: WinPrefixKind) -> bool
  pub fn win_long_prefix(path: str, utf16_len: u64, has_dot: bool) -> WinLongPrefix
  pub fn win_mkdir_ends(b: [u8]) -> Option<std.Vec<u64>>
  pub fn win_next_dir_end(b: [u8], from: u64, end: u64, verbatim: bool) -> u64
  pub fn win_prefix_is_complete(b: [u8], wp: WinPrefix) -> bool
  pub fn win_trim_end(b: [u8], wp: WinPrefix) -> u64
  pub fn with_extension_in(flavor: PathFlavor, p: str, ext: str) -> str fails { std.NotFound }
std/path/os_path.blood:
  impl std.Default for std.path.OsPath
  impl std.Eq for std.path.OsPath
  impl std.Hash for std.path.OsPath
  impl std.Ord for std.path.OsPath
  pub struct OsPath
  pub fn OsPath.display_safe(p: OsPath) -> str
  pub fn OsPath.ends_with_bytes(p: OsPath, suffix: [u8]) -> bool
  pub fn OsPath.eq_bytes(p: OsPath, other: [u8]) -> bool
```

## `std.url.*`
```text
std/url.blood:
  impl std.Eq for std.url.Param
  impl std.Eq for std.url.Url
  pub struct std.url.Param
  impl std.Show for std.url.Param
  impl std.Show for std.url.Url
  pub struct std.url.Url
  pub struct std.url.View
std/url/builder.blood:
  pub struct std.url.Builder
  pub fn std.url.Builder.finish(move b: std.url.Builder) -> str fails { std.Malformed }
  pub fn std.url.Builder.lit(mut b: std.url.Builder, s: str)
  pub fn std.url.Builder.push_i64_part(mut b: std.url.Builder, n: i64)
  pub fn std.url.Builder.push_str_part(mut b: std.url.Builder, s: str)
  pub fn std.url.Builder.push_u64_part(mut b: std.url.Builder, n: u64)
  pub fn std.url.Builder.val<T: std.url.ToPart>(mut b: std.url.Builder, v: T)
  pub trait std.url.ToPart
  pub fn std.url.begin(holes: u64, static_bytes: u64) -> std.url.Builder
std/url/codec_query.blood:
  pub fn std.url.decode_component(s: str, mut text: str) fails { std.Malformed }
  pub fn std.url.decode_segment(s: str, mut text: str) fails { std.Malformed }
  pub fn std.url.encode_component(mut s: str, x: str)
  pub fn std.url.encode_component_bytes(mut s: str, bytes: [u8])
  pub fn std.url.encode_form(mut s: str, x: str)
  pub fn std.url.encode_form_bytes(mut s: str, bytes: [u8])
  pub fn std.url.next_param(query: str, mut at: u64) -> std.url.Param fails { NotFound, std.Malformed }
  pub fn std.url.push_query(mut s: str, key: str, value: str)
  pub fn std.url.push_with_query(mut s: str, base: str, key: str, value: str)
  pub fn std.url.query_param(query: str, key: str) -> str fails { NotFound, std.Malformed }
std/url/idna.blood:
  impl std.Eq for std.url.IdnaOptions
  pub struct std.url.IdnaOptions
  pub fn std.url.IdnaOptions.default() -> std.url.IdnaOptions
  impl std.Show for std.url.IdnaOptions
  pub fn std.url.domain_to_ascii(domain: str) -> str fails { std.Malformed }
  pub fn std.url.domain_to_ascii_with(domain: str, options: std.url.IdnaOptions) -> str fails { std.Malformed }
  pub fn std.url.domain_to_unicode(domain: str) -> str fails { std.Malformed }
  pub fn std.url.domain_to_unicode_with(domain: str, options: std.url.IdnaOptions) -> str fails { std.Malformed }
  pub fn std.url.punycode_decode(input: str) -> str fails { std.Malformed }
  pub fn std.url.punycode_encode(input: str) -> str fails { std.Malformed }
std/url/parse.blood:
  pub fn std.url.Url.resolve(base: std.url.Url, reference: str) -> std.url.Url from {} fails { std.Malformed }
  pub fn std.url.parse(s: str) -> std.url.Url from {} fails { std.Malformed }
  pub fn std.url.parse_bytes(raw: [u8]) -> std.url.Url from {} fails { std.Malformed }
  pub fn std.url.parse_view(s: str) -> std.url.View from { s } fails { std.Malformed }
  pub fn std.url.resolve(base: str, reference: str) -> std.url.Url from {} fails { std.Malformed }
std/url/whatwg.blood:
  pub fn std.url.Url.href(u: std.url.Url) -> str from {}
  pub fn std.url.Url.origin(u: std.url.Url) -> str from {}
  pub fn std.url.Url.password(u: std.url.Url) -> view str from { u }
  pub fn std.url.Url.username(u: std.url.Url) -> view str from { u }
```

## `brotli.*`
```text
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli.blood:
  pub struct Bits
  pub fn Bits.empty() -> Bits
  pub const DEFAULT_MAX_OUT: u64
  impl Eq for brotli.Bits
  impl Eq for brotli.Error
  pub enum Error
  impl Show for brotli.Bits
  impl Show for brotli.Error
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli/decode.blood:
  impl Eq for brotli.MetaHeader
  pub fn decompress(input: [u8], max_out: u64) -> Vec<u8> fails { Error }
  pub fn decompress_into(input: [u8], max_out: u64, mut out: Vec<u8>) -> u64 fails { Error }
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli/fast.blood:
  impl Eq for brotli.ChunkExit
  impl Eq for brotli.FastExit
  impl Eq for brotli.Pending
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli/huffman.blood:
  pub struct Huffman
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli/state.blood:
  pub struct BlockState
  pub struct Decoder
  pub fn Decoder.new(max_out: u64, base: u64) -> Decoder
.blood/pkgs/34e30df77accd39de278609f30181eeae12ff323e1950d86f8089570b24ef1a6/brotli/tables.blood:
  pub struct TrSpec
```

## `xml.*`
```text
.blood/pkgs/ca2dd77929802bd272f4bb002db52121cb9a962fe95f6949831f1b8f889f070e/entities.blood:
  pub fn decode(src: [u8]) -> str
  pub fn decode_into(src: [u8], mut out: std.bytes.Bytes)
  pub fn escape_attr(mut out: std.bytes.Bytes, s: str)
  pub fn escape_text(mut out: std.bytes.Bytes, s: str)
.blood/pkgs/ca2dd77929802bd272f4bb002db52121cb9a962fe95f6949831f1b8f889f070e/scanner.blood:
  pub struct Scanner
  pub fn Scanner.buffer(s: Scanner) -> [u8]
  pub fn Scanner.buffered_bytes(s: Scanner) -> u64
  pub fn Scanner.examined_bytes(s: Scanner) -> u64
  pub fn Scanner.finish(mut s: Scanner)
  pub fn Scanner.new() -> Scanner
  pub fn Scanner.next(mut s: Scanner) -> Step fails { Error }
  pub fn Scanner.offset(s: Scanner) -> u64
  pub fn Scanner.push(mut s: Scanner, chunk: [u8])
  pub fn Scanner.try_push(mut s: Scanner, chunk: [u8]) fails { Error }
  pub fn Scanner.with_options(opts: Options) -> Scanner
.blood/pkgs/ca2dd77929802bd272f4bb002db52121cb9a962fe95f6949831f1b8f889f070e/types.blood:
  pub struct Attribute
  pub fn Attribute.local(a: Attribute, buf: [u8]) -> [u8]
  pub fn Attribute.named(a: Attribute, buf: [u8], name: str) -> bool
  pub fn Attribute.prefix(a: Attribute, buf: [u8]) -> [u8]
  pub fn Attribute.qualified(a: Attribute, buf: [u8]) -> [u8]
  pub fn Attribute.raw_value(a: Attribute, buf: [u8]) -> [u8]
  pub fn Attribute.value(a: Attribute, buf: [u8]) -> str
  pub struct Attributes
  pub fn Attributes.next(mut a: Attributes, buf: [u8]) -> Option<Attribute>
  impl Eq for xml.Attribute
  impl Eq for xml.Error
  impl Eq for xml.Fault
  impl Eq for xml.Options
  impl Eq for xml.Step
  impl Eq for xml.Token
  impl Eq for xml.TokenKind
  impl Eq for xml.Utf8Step
  pub enum Error
  pub enum Fault
  pub struct Options
  pub fn Options.standard() -> Options
  impl Show for xml.Attribute
  impl Show for xml.Error
  impl Show for xml.Fault
  impl Show for xml.Options
  impl Show for xml.Step
  impl Show for xml.Token
  impl Show for xml.TokenKind
  impl Show for xml.Utf8Step
  pub enum Step
  pub struct Token
  pub fn Token.attr(t: Token, buf: [u8], name: str) -> Option<Attribute>
  pub fn Token.attr_qualified(t: Token, buf: [u8], qualified: str) -> Option<Attribute>
  pub fn Token.attrs(t: Token, buf: [u8]) -> Attributes
  pub fn Token.content(t: Token, buf: [u8]) -> [u8]
  pub fn Token.local(t: Token, buf: [u8]) -> [u8]
  pub fn Token.named(t: Token, buf: [u8], name: str) -> bool
  pub fn Token.prefix(t: Token, buf: [u8]) -> [u8]
  pub fn Token.qualified(t: Token, buf: [u8]) -> [u8]
  pub enum TokenKind
```

## `regex.Matcher*`
```text
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/match.blood:
  pub struct Matcher
  pub fn Matcher.compile(pattern: str, options: CompileOptions) -> Matcher fails { Refused }
  pub fn Matcher.compile_with_unicode(pattern: str, tables: Unicode, options: CompileOptions) -> Matcher fails { Refused }
  pub fn Matcher.from_parsed(parsed: Parsed, options: CompileOptions) -> Matcher fails { Refused }
  pub fn Matcher.has_fast_wide_class(m: Matcher) -> bool
  pub fn Matcher.has_flat_dfa(m: Matcher) -> bool
  pub fn Matcher.has_teddy(m: Matcher) -> bool
  pub fn Matcher.is_anchored(m: Matcher) -> bool
  pub fn Matcher.prefilter(m: Matcher) -> Prefilter
  pub fn Matcher.teddy_is_full(m: Matcher) -> bool
  pub fn Matcher.uses_pike(m: Matcher) -> bool
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/match/find.blood:
  pub fn Matcher.capture_index(m: Matcher, name: str) -> Option<u64>
  pub fn Matcher.capture_names(m: Matcher) -> [str]
  pub fn Matcher.captures(m: Matcher, hay: str) -> Option<Captures>
  pub fn Matcher.captures_all(m: Matcher, hay: str) -> Vec<Captures>
  pub fn Matcher.captures_at(m: Matcher, hay: str, from: u64) -> Option<Captures>
  pub fn Matcher.find_all_bytes_into(m: Matcher, hay: [u8], mut out: buf<Span>)
  pub fn Matcher.find_all_bytes_into_scratch(m: Matcher, hay: [u8], mut scratch: Scratch, mut out: buf<Span>)
  pub fn Matcher.find_bytes_at(m: Matcher, hay: [u8], from: u64) -> Option<Span>
  pub fn Matcher.find_bytes_at_scratch(m: Matcher, hay: [u8], from: u64, mut scratch: Scratch) -> Option<Span>
  pub fn Matcher.is_match_bytes_at(m: Matcher, hay: [u8], from: u64) -> bool
  pub fn Matcher.is_match_bytes_at_scratch(m: Matcher, hay: [u8], from: u64, mut scratch: Scratch) -> bool
  pub fn Matcher.matches(m: Matcher, s: str) -> bool
  pub fn Matcher.scratch(m: Matcher) -> Scratch
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/match/scan.blood:
  pub fn Matcher.next_candidate(m: Matcher, data: [u8], from: u64, to: u64) -> u64 requires from <= to && to <= data.len
```

## `regex.compile_pcre*`
```text
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/pcre.blood:
  pub fn compile_pcre(pattern: str) -> PcreMatcher fails { Refused }
  pub fn compile_pcre_with(pattern: str, opts: PcreOptions) -> PcreMatcher fails { Refused }
```

## `regex.pattern*`
```text
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/parse.blood:
  pub struct PatternInfo
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/pattern.blood:
  pub fn pattern(text: str, u: Unicode) -> Compiled fails { Refused }
  pub fn pattern_unicode(text: str) -> Compiled fails { Refused }
```

## `regex.scanner*`
```text
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/pattern.blood:
  pub fn scanner(c: Compiled) -> Scanner
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/regex.blood:
  pub struct Scanner
  pub fn Scanner.empty() -> Scanner
  pub fn Scanner.from_tables( first: [u16; 128], eof: u64, move edges: buf<Edge>, move pages: buf<u16>, move cells: buf<u8>, move runs: buf<Run>, ) -> Option<Scanner>
```

## `regex.Pike*`
```text
.blood/pkgs/14f10015cc60b0571aab3d6ad581a14a88347a122ba13e1e3426c3dc47bdcd93/pike.blood:
  pub struct Pike
  pub fn Pike.work(p: Pike) -> PikeWork
  pub struct PikeWork
  pub fn pike(text: str, u: Unicode) -> Pike fails { Refused }
  pub fn pike_captures_all_bytes(m: Matcher, d: [u8]) -> buf<Captures>
  pub fn pike_captures_all_bytes_raw(m: Matcher, d: [u8]) -> buf<Captures>
  pub fn pike_find_all_bytes(m: Matcher, d: [u8]) -> buf<Span>
  pub fn pike_find_all_bytes_raw(m: Matcher, d: [u8]) -> buf<Span>
  pub fn pike_from_parsed(parsed: Parsed) -> Pike fails { Refused }
  pub fn pike_unicode(text: str) -> Pike fails { Refused }
```

## `bsqlite.Db*`
```text
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/storage/format.blood:
  pub struct DbHeader
```

## `bsqlite.open*`
```text
error: no match for 'bsqlite.open*'
```

## `bsqlite.Statement*`
```text
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/session/statement.blood:
  pub linear struct Statement
  pub fn Statement.release_closed(move st: Statement) -> Option<Statement>
  pub enum StatementEnd
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/session/statement/exec.blood:
  pub fn Statement.bind(mut st: Statement, index: u32, value: OwnedVal) fails { Error }
  pub fn Statement.cancel(move st: Statement, mut db: Database) -> StatementEnd needs { std.sys.Fs }
  pub fn Statement.clear_bindings(mut st: Statement) fails { Error }
  pub fn Statement.column(st: Statement, column: u32) -> view OwnedVal from { st } fails { Error }
  pub fn Statement.column_count(st: Statement) -> u32
  pub fn Statement.column_decltype(st: Statement, column: u32) -> [u8] from { st } fails { Error }
  pub fn Statement.column_name(st: Statement, column: u32) -> [u8] from { st } fails { Error }
  pub fn Statement.finish(move st: Statement, mut db: Database) -> StatementEnd needs { std.sys.Fs }
  pub fn Statement.parameter_count(st: Statement) -> u32
  pub fn Statement.reset(mut st: Statement, mut db: Database) needs { std.sys.Fs } fails { Error }
  pub fn Statement.step(mut st: Statement, mut db: Database) -> StepResult needs { std.sys.Fs } fails { Error }
```

## `bsqlite.Row*`
```text
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/database.blood:
  pub struct RowSet
  pub fn RowSet.cell(r: RowSet, row: u64, column: u64) -> Option<view OwnedVal>
  pub fn RowSet.get(r: RowSet, row: u64) -> Option<view OutRow>
  pub fn RowSet.is_empty(r: RowSet) -> bool
  pub fn RowSet.len(r: RowSet) -> u64
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/sql/eval.blood:
  struct bsqlite.RowView
  fn bsqlite.RowView.buf(row: RowView, q: Query, scratch: std.bytes.Bytes) -> Buf
.blood/pkgs/d9664b3cf23238c2b819a8b9f39324137f4204a72578e28e9c3a67285454ae14/tree/btree.blood:
  pub struct RowRange
```

## `bsqlite.Value*`
```text
error: no match for 'bsqlite.Value*'
```

## `http.Client*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/app/middleware.blood:
  pub fn ClientResponse.retry_after_secs(r: ClientResponse) -> Option<u64>
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/decompress.blood:
  pub layer http.Client.Decompress(max_bytes: u64): Client needs { Client }
  pub layer http.Client.DecompressWith(config: DecompressConfig): Client needs { Client }
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/error.blood:
  pub enum ClientError
  pub fn ClientError.describe(err: ClientError) -> str
  pub fn ClientError.is_retryable(err: ClientError) -> bool
  pub fn ClientError.status(err: ClientError) -> Option<u16>
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/headers.blood:
  pub struct ClientHeader
  pub struct ClientHeaders
  pub fn ClientHeaders.append(mut h: ClientHeaders, name: str, value: str) fails { InvalidHeader }
  pub fn ClientHeaders.append_bytes(mut h: ClientHeaders, name: str, value: [u8]) fails { InvalidHeader }
  pub fn ClientHeaders.contains(h: ClientHeaders, name: str) -> bool
  pub fn ClientHeaders.entries(h: ClientHeaders) -> [ClientHeader]
  pub fn ClientHeaders.get(h: ClientHeaders, name: str) -> Option<str>
  pub fn ClientHeaders.get_all(h: ClientHeaders, name: str) -> Vec<str>
  pub fn ClientHeaders.get_bytes(h: ClientHeaders, name: str) -> Option<[u8]> from { h }
  pub fn ClientHeaders.is_empty(h: ClientHeaders) -> bool
  pub fn ClientHeaders.len(h: ClientHeaders) -> u64
  pub fn ClientHeaders.new() -> ClientHeaders
  pub fn ClientHeaders.remove(mut h: ClientHeaders, name: str)
  pub fn ClientHeaders.set(mut h: ClientHeaders, name: str, value: str) fails { InvalidHeader }
  pub fn ClientHeaders.set_bytes(mut h: ClientHeaders, name: str, value: [u8]) fails { InvalidHeader }
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/layers.blood:
  pub layer http.Client.BaseUrl(move base: str): Client needs { Client }
  pub layer http.Client.Bearer(move token: str): Client needs { Client }
  pub layer http.Client.Cookies( jar: std.sync.Shared<std.sync.Mutex<CookieJar>>, ): Client needs { Client, std.sys.Clock }
  pub layer http.Client.DefaultHeader(move name: str, move value: str): Client needs { Client }
  pub layer http.Client.Redirects(config: RedirectConfig): Client needs { Client }
  pub layer http.Client.Retry(move config: RetryConfig): Client needs { Client, std.sys.Clock }
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/live.blood:
  pub const CLIENT_FETCH_NO_TIMEOUT_MS: u64
  pub bundle http.Client.Host
  pub layer http.Client.Live: Client needs { std.sys.Net, std.sys.Clock, std.sys.Poll, std.sys.Random, std.sys.TlsRoots, http.HostLookup, std.tasks.Tasks }
  pub layer ClientFetch(config: ClientFetchConfig): Client, ClientFetchCtrl needs { std.sys.Net, std.sys.Clock, std.sys.Poll, std.sys.Random, std.sys.TlsRoots, http.HostLookup }
  pub struct ClientFetchConfig
  pub fn ClientFetchConfig.default() -> ClientFetchConfig
  pub fn ClientFetchConfig.with_allow_http(config: ClientFetchConfig, allow_http: bool) -> ClientFetchConfig
  pub service ClientFetchCtrl
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/request.blood:
  pub const CLIENT_DEFAULT_MAX_RESPONSE_BYTES: u64
  pub enum ClientBody
  pub fn ClientBody.default_content_type(b: ClientBody) -> Option<str>
  pub fn ClientBody.is_empty(b: ClientBody) -> bool
  pub fn ClientBody.len(b: ClientBody) -> u64
  pub struct ClientRequest
  pub fn ClientRequest.delete(url: str) -> ClientRequest
  pub fn ClientRequest.get(url: str) -> ClientRequest
  pub fn ClientRequest.head(url: str) -> ClientRequest
  pub fn ClientRequest.new(method: Method, url: str) -> ClientRequest
  pub fn ClientRequest.patch(url: str) -> ClientRequest
  pub fn ClientRequest.post(url: str) -> ClientRequest
  pub fn ClientRequest.put(url: str) -> ClientRequest
  pub fn ClientRequest.with_added_header(move r: ClientRequest, name: str, value: str) -> ClientRequest fails { InvalidHeader }
  pub fn ClientRequest.with_bearer(move r: ClientRequest, token: str) -> ClientRequest fails { InvalidHeader }
  pub fn ClientRequest.with_bytes_body(move r: ClientRequest, move data: Vec<u8>) -> ClientRequest
  pub fn ClientRequest.with_header(move r: ClientRequest, name: str, value: str) -> ClientRequest fails { InvalidHeader }
```

## `http.OpenedResponse*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/app/middleware.blood:
  pub fn OpenedResponse.retry_after_secs(r: OpenedResponse) -> Option<u64>
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/service.blood:
  pub linear struct OpenedResponse
  pub fn OpenedResponse.close(move r: OpenedResponse) needs { Client } fails { ClientError }
  pub fn OpenedResponse.close_quiet(move r: OpenedResponse) needs { Client }
  pub fn OpenedResponse.header(r: OpenedResponse, name: str) -> Option<str>
  pub fn OpenedResponse.into_parts(move r: OpenedResponse) -> (u16, ClientHeaders, BodyHandle)
  pub fn OpenedResponse.is_ok(r: OpenedResponse) -> bool
  pub fn OpenedResponse.new(status: u16, move headers: ClientHeaders, move body: BodyHandle) -> OpenedResponse
```

## `http.execute*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/redirect.blood:
  pub fn execute_with_redirects( req: ClientRequest, config: RedirectConfig, ) -> ClientResponse needs { http.Client } fails { ClientError }
  pub fn execute_with_retry_and_redirects( req: ClientRequest, move retry_config: RetryConfig, redirect_config: RedirectConfig, ) -> ClientResponse needs { http.Client, std.sys.Clock } fails { ClientError }
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/retry.blood:
  pub fn execute_with_retry( req: ClientRequest, move config: RetryConfig, ) -> ClientResponse needs { http.Client, std.sys.Clock } fails { ClientError }
```

## `http.RedirectConfig*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/redirect.blood:
  pub struct RedirectConfig
```

## `http.RetryConfig*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/client/retry.blood:
  pub struct RetryConfig
  pub fn RetryConfig.backoff(options: BackoffOptions) -> RetryConfig
```

## `http.HttpStream*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/h1/stream_client.blood:
  pub linear struct HttpStream
  pub fn HttpStream.abort(mut s: HttpStream) needs { http.Tls, std.sys.Net, std.sys.Poll }
  pub fn HttpStream.bytes_read(s: HttpStream) -> u64
  pub fn HttpStream.close(move s: HttpStream) needs { http.Tls, std.sys.Net, std.sys.Poll }
  pub fn HttpStream.for_each_sse(mut s: HttpStream, on_event: |SseEvent| -> bool) needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.for_each_sse_with_cancel( mut s: HttpStream, cancel: std.tasks.CancelToken, on_event: |SseEvent| -> bool, ) needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.framing(s: HttpStream) -> BodyFraming
  pub fn HttpStream.header(s: HttpStream, name: str) -> Option<str>
  pub fn HttpStream.headers(s: HttpStream) -> ClientHeaders
  pub fn HttpStream.is_closed(s: HttpStream) -> bool
  pub fn HttpStream.is_done(s: HttpStream) -> bool
  pub fn HttpStream.is_ok(s: HttpStream) -> bool
  pub fn HttpStream.is_redirect(s: HttpStream) -> bool
  pub fn HttpStream.is_tls(s: HttpStream) -> bool
  pub fn HttpStream.method(s: HttpStream) -> Method
  pub fn HttpStream.minor(s: HttpStream) -> u8
  pub fn HttpStream.next_chunk(mut s: HttpStream) -> Option<Vec<u8>> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.next_chunk_with_cancel( mut s: HttpStream, cancel: std.tasks.CancelToken, ) -> Option<Vec<u8>> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.next_sse(mut s: HttpStream, mut parser: SseParser) -> Option<SseEvent> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.next_sse_with_cancel( mut s: HttpStream, mut parser: SseParser, cancel: std.tasks.CancelToken, ) -> Option<SseEvent> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.open(req: ClientRequest, config: StreamConfig) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, http.HostLookup } fails { ClientError }
  pub fn HttpStream.open_fd(move fd: std.os.Fd, req: ClientRequest, config: StreamConfig) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.open_fd_with_cancel( move fd: std.os.Fd, req: ClientRequest, config: StreamConfig, cancel: std.tasks.CancelToken, ) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.open_tls(move stream: TlsStream, req: ClientRequest, config: StreamConfig) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.open_tls_with_cancel( move stream: TlsStream, req: ClientRequest, config: StreamConfig, cancel: std.tasks.CancelToken, ) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.open_with_cancel( req: ClientRequest, config: StreamConfig, cancel: std.tasks.CancelToken, ) -> HttpStream from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, http.HostLookup, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.raw_headers(s: HttpStream) -> str
  pub fn HttpStream.read_all_bytes(mut s: HttpStream) -> Vec<u8> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.read_all_bytes_with_cancel( mut s: HttpStream, cancel: std.tasks.CancelToken, ) -> Vec<u8> from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.read_all_text(mut s: HttpStream) -> str from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock } fails { ClientError }
  pub fn HttpStream.read_all_text_with_cancel( mut s: HttpStream, cancel: std.tasks.CancelToken, ) -> str from {} needs { http.Tls, std.sys.Net, std.sys.Poll, std.sys.Clock, std.tasks.Tasks } fails { ClientError }
  pub fn HttpStream.reply_head(s: HttpStream) -> ReplyHead
  pub fn HttpStream.status(s: HttpStream) -> u16
  pub fn HttpStream.url(s: HttpStream) -> str
```

## `http.StreamConfig*`
```text
.blood/pkgs/8d0f58c94baea36e66b64c931426f3673f28a199db947d452310556f4c67a2ed/h1/stream_client.blood:
  pub struct StreamConfig
  pub fn StreamConfig.default() -> StreamConfig
```


## HTTP Server Signatures (`http.App`, `http.RouterBuilder`, `http.serve_*`)
```text
error: /home/foys/dev/bloodstream/pkg/server/package.blood: 3:68: 'Signals' is not a capability in 'caps' (valid: Fs, Net, Process, Env, Stdio, Tty, Clock, Random, Db, Scheduler)
```
