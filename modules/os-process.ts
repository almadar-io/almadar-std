import type { StdOperatorMeta } from '../types.js';
import { BOOLEAN, NUMBER, STRING, lit, list, mapOf, nullable, shape, union } from '../signature.js';
import { OS_COMMAND, OS_HANDLE, OS_PATH, OS_SIGNAL, OS_STREAM_MODE, OS_STRING_LIST, arg, osEffect } from './os-common.js';

const SPAWN_CONFIG = shape({
  cwd: nullable(OS_PATH),
  env: nullable(mapOf(STRING, nullable(STRING))),
  stdin: OS_STREAM_MODE,
  stdout: OS_STREAM_MODE,
  stderr: OS_STREAM_MODE,
  detached: BOOLEAN,
  priority: union(lit('normal'), lit('low')),
}, ['cwd', 'env', 'stdin', 'stdout', 'stderr', 'detached', 'priority']);

export const OS_PROCESS_OPERATORS: Record<string, StdOperatorMeta> = {
  'os/spawn': osEffect({
    answer: shape({ pid: NUMBER, stdin: NUMBER, stdout: NUMBER, stderr: NUMBER }, ['stdin', 'stdout', 'stderr']),
    grant: [{ kind: 'exec', command: 0, options: 2 }],
    description: 'Start a child process (grant exec; the command is matched against the grant by exact string and never run through a shell). Success payload: { pid, stdin?, stdout?, stderr? }; a piped stream is an fd read or written with os/read and os/write. A detached child runs in its own session and process group and outlives the program that started it; it takes no piped stream. A low-priority child runs ten nice steps below the program (below-normal class on Windows), so the scheduler serves the program first when they compete for CPU; normal (the default) keeps the program\'s priority.',
    params: [arg('command', OS_COMMAND, 'Command, matched exactly against the exec grant; an anchored record { anchor, path } or { anchor: { env } } is matched against an anchored grant'), arg('args', OS_STRING_LIST, 'Arguments'), arg('config', SPAWN_CONFIG, 'Working directory, environment, stdio modes (inherit, pipe or null), whether the child is detached, and its scheduling priority (normal or low); every field is optional: an absent stdio mode is null, detached false, priority normal')],
    example: '["os/spawn", "git", ["status"], { "cwd": null, "env": null, "stdin": "null", "stdout": "pipe", "stderr": "inherit", "detached": false }, { "emit": { "success": "PROC_STARTED", "failure": "PROC_FAILED" } }]',
  }),
  'os/wait': osEffect({
    answer: shape({ code: NUMBER, signal: NUMBER }, ['code', 'signal']),
    grant: [],
    description: 'Wait for a child process to end (grant exec). Success payload: { code?, signal? }.',
    params: [arg('pid', OS_HANDLE, 'Process id from os/spawn')],
    example: '["os/wait", "@payload.pid", { "emit": { "success": "PROC_ENDED", "failure": "PROC_FAILED" } }]',
  }),
  'os/kill': osEffect({
    answer: shape({}),
    grant: [{ kind: 'self-signal', pid: 0 }],
    description: 'Send a signal to a child process this program spawned, to its own process (os/pid) under the grant sys self-signal, or to another process of the user the program runs as under the grant sys process-signal (never to another user\'s process, process 1 or a process group; on Windows never a pid below 5, the idle process and System). Success payload: {}.',
    params: [arg('pid', OS_HANDLE, 'Process id'), arg('signal', OS_SIGNAL, 'Signal name: TERM, KILL, INT, HUP, QUIT, USR1, USR2, STOP or CONT')],
    example: '["os/kill", "@payload.pid", "TERM", { "emit": { "success": "PROC_SIGNALLED", "failure": "PROC_FAILED" } }]',
  }),
  'os/pid': osEffect({
    answer: shape({ pid: NUMBER }),
    grant: [],
    description: 'Read the host process id (grant exec). Success payload: { pid }.',
    params: [],
    example: '["os/pid", { "emit": { "success": "PID_READ", "failure": "PROC_FAILED" } }]',
  }),
  'os/ppid': osEffect({
    answer: shape({ pid: NUMBER }),
    grant: [],
    description: 'Read the parent process id (grant exec). Success payload: { pid }.',
    params: [],
    example: '["os/ppid", { "emit": { "success": "PPID_READ", "failure": "PROC_FAILED" } }]',
  }),
  'os/current-exe': osEffect({
    answer: shape({ path: STRING }),
    grant: [],
    description: 'Read the absolute path of the running host binary, so a program can locate the binaries installed beside it (no grant: a fact of the process itself, like os/pid). Success payload: { path }.',
    params: [],
    example: '["os/current-exe", { "emit": { "success": "EXE_READ", "failure": "PROC_FAILED" } }]',
  }),
  'os/watch-process': osEffect({
    answer: shape({}),
    events: shape({ pid: NUMBER, name: STRING, exitCode: NUMBER, signal: STRING, args: list(STRING), duration: NUMBER }),
    grant: [],
    description: 'Watch a process by name (grant exec). Events are { pid, name, exitCode, signal, args, duration } as processes start and exit. The options object also takes debounceMs.',
    params: [arg('name', STRING, 'Process name to monitor (e.g., "orbital")'), arg('args', OS_STRING_LIST, 'Arguments the process must carry, e.g. ["validate"]')],
    stream: true,
    example: '["os/watch-process", "orbital", ["validate"], { "emit": { "success": "PROC_EVENT", "failure": "WATCH_FAILED", "key": "orbital-proc" } }]',
  }),
  'os/watch-signal': osEffect({
    answer: shape({}),
    events: shape({ signal: STRING }),
    grant: [],
    description: 'Receive an OS signal (grant exec). Events are { signal }.',
    params: [arg('signal', OS_SIGNAL, 'Signal name: USR1, USR2, HUP or TERM')],
    stream: true,
    example: '["os/watch-signal", "USR1", { "emit": { "success": "SIGNAL_SEEN", "failure": "WATCH_FAILED", "key": "usr1" } }]',
  }),
};

