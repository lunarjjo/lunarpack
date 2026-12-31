'use strict';

/**
 * Command line interface. `main(argv, io)` returns an exit code and never
 * calls process.exit directly, so it can be tested in-process.
 */

const fs = require('node:fs');
const path = require('node:path');
const { pack, normalizeFormat, CONFIG_FILE } = require('./pack');
const { parseBudget, formatTokens } = require('./tokens');
const { scan } = require('./walk');
const { renderTree } = require('./render');
const { startServer } = require('./server');
const { startMcp } = require('./mcp');

const VERSION = require('../package.json').version;

const HELP = `lunarpack ${VERSION} — pack a repository into one clean, secret-free context file.

USAGE
  lunarpack [path] [options]          pack to stdout (default path: .)
  lunarpack serve [path] [--port N]   live playground at http://127.0.0.1:4173
  lunarpack mcp [path]                MCP server over stdio (pack_repository, list_files, pack_tree)
  lunarpack init [path]               write a starter ${CONFIG_FILE}

PACK OPTIONS
  -f, --focus <text>      rank files by relevance to a question or topic (repeatable)
  -b, --budget <n>        token budget, e.g. 32k or 64000; 0 = unlimited (default)
  -F, --format <name>     markdown (default), xml, plain, json
  -i, --include <glob>    only consider files matching this glob (repeatable)
  -x, --exclude <glob>    extra ignore pattern (repeatable)
  -o, --out <file>        write the output to a file instead of stdout
      --list              show the ranked file list and what fits in the budget
      --tree              print only the file tree
      --no-redact         turn secret redaction off (not recommended)
      --no-gitignore      ignore .gitignore rules
      --max-file <kb>     skip files larger than this many kilobytes (default 256)
      --config <file>     read config from this file instead of <path>/${CONFIG_FILE}
      --no-config         do not read ${CONFIG_FILE}
      --force             (init) overwrite an existing ${CONFIG_FILE}
  -h, --help              show this help
  -v, --version           show the version

EXAMPLES
  lunarpack . --focus "payment retry" --budget 32k
  lunarpack . --budget 64k --format xml --out context.xml
  lunarpack . --list --focus "auth"
  lunarpack serve . --port 4173
  npx github:lunarjjo/lunarpack . --budget 32k

Secrets (tokens, keys, passwords, .env values) are replaced with
[REDACTED:<rule>] before packing. Nothing leaves your machine.
`;

class UsageError extends Error {}

const VALUE_FLAGS = new Set(['focus', 'budget', 'format', 'include', 'exclude', 'out', 'max-file', 'config', 'port', 'host']);
const BOOL_FLAGS = new Set(['list', 'tree', 'no-redact', 'no-gitignore', 'no-config', 'force', 'help', 'version']);
const SHORT_FLAGS = {
  f: 'focus', b: 'budget', F: 'format', i: 'include', x: 'exclude', o: 'out', h: 'help', v: 'version',
};

function parseArgs(argv) {
  const opts = {
    command: 'pack',
    path: null,
    focus: [],
    include: [],
    exclude: [],
    budget: undefined,
    format: undefined,
    out: null,
    maxFile: undefined,
    config: undefined,
    port: undefined,
    host: undefined,
    list: false,
    tree: false,
    redact: undefined,
    gitignore: undefined,
    force: false,
    help: false,
    version: false,
  };

  const args = [...argv];
  // Recognized subcommands must come first.
  if (args.length && ['serve', 'mcp', 'init'].includes(args[0])) {
    opts.command = args.shift();
  }

  const positionals = [];
  for (let i = 0; i < args.length; i++) {
    let arg = args[i];
    if (arg === '--') {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      let name = arg.slice(2);
      let inline = null;
      const eq = name.indexOf('=');
      if (eq !== -1) {
        inline = name.slice(eq + 1);
        name = name.slice(0, eq);
      }
      if (VALUE_FLAGS.has(name)) {
        let value = inline;
        if (value === null) {
          if (i + 1 >= args.length) throw new UsageError(`Option --${name} needs a value.`);
          value = args[++i];
        }
        assignValue(opts, name, value);
      } else if (BOOL_FLAGS.has(name)) {
        if (inline !== null) throw new UsageError(`Option --${name} does not take a value.`);
        assignBool(opts, name);
      } else {
        throw new UsageError(`Unknown option --${name}. Run "lunarpack --help" for usage.`);
      }
      continue;
    }
    if (arg.length > 1 && arg.startsWith('-')) {
      // Short option, possibly with attached value: -b32k, -f "auth"
      const short = arg.slice(1, 2);
      const name = SHORT_FLAGS[short];
      if (!name) throw new UsageError(`Unknown option -${short}. Run "lunarpack --help" for usage.`);
      if (BOOL_FLAGS.has(name)) {
        if (arg.length > 2) {
          // Allow grouped boolean shorts like -hv only when every letter is known.
          for (const ch of arg.slice(1)) {
            const mapped = SHORT_FLAGS[ch];
            if (!mapped || !BOOL_FLAGS.has(mapped)) throw new UsageError(`Unknown option -${ch}.`);
            assignBool(opts, mapped);
          }
        } else {
          assignBool(opts, name);
        }
      } else {
        let value = arg.slice(2);
        if (!value) {
          if (i + 1 >= args.length) throw new UsageError(`Option -${short} needs a value.`);
          value = args[++i];
        }
        assignValue(opts, name, value);
      }
      continue;
    }
    positionals.push(arg);
  }

  if (positionals.length > 1) {
    throw new UsageError(`Unexpected argument "${positionals[1]}". Only one path is allowed.`);
  }
  if (positionals.length === 1) opts.path = positionals[0];
  return opts;
}

function assignValue(opts, name, value) {
  switch (name) {
    case 'focus': opts.focus.push(value); break;
    case 'include': opts.include.push(value); break;
    case 'exclude': opts.exclude.push(value); break;
    case 'budget': opts.budget = value; break;
    case 'format': opts.format = value; break;
    case 'out': opts.out = value; break;
    case 'max-file': opts.maxFile = value; break;
    case 'config': opts.config = value; break;
    case 'port': opts.port = value; break;
    case 'host': opts.host = value; break;
    default: throw new UsageError(`Unknown option --${name}.`);
  }
}

function assignBool(opts, name) {
  switch (name) {
    case 'list': opts.list = true; break;
    case 'tree': opts.tree = true; break;
    case 'no-redact': opts.redact = false; break;
    case 'no-gitignore': opts.gitignore = false; break;
    case 'no-config': opts.config = false; break;
    case 'force': opts.force = true; break;
    case 'help': opts.help = true; break;
    case 'version': opts.version = true; break;
    default: throw new UsageError(`Unknown option --${name}.`);
  }
}

function resolveMaxFile(value) {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new UsageError('--max-file must be a positive number of kilobytes.');
  return Math.floor(n * 1024);
}

function loadExplicitConfig(root, configPath) {
  // `--config <file>`: read that file and hand pack() its content as config.
  if (configPath === undefined || configPath === false) return configPath;
  const abs = path.resolve(configPath);
  let raw;
  try {
    raw = fs.readFileSync(abs, 'utf8');
  } catch (err) {
    throw new UsageError(`Cannot read config file ${configPath}: ${err.message}`);
  }
  let parsed;
  try {
    parsed = raw.trim() ? JSON.parse(raw) : {};
  } catch (err) {
    throw new UsageError(`Invalid config file ${configPath}: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new UsageError(`Invalid config file ${configPath}: expected a JSON object.`);
  }
  return parsed;
}

function buildPackOptions(opts, root) {
  let budget;
  if (opts.budget !== undefined) {
    budget = parseBudget(opts.budget);
    if (budget === null) throw new UsageError(`Invalid budget "${opts.budget}". Use a token count like 32k or 64000 (0 = unlimited).`);
  }
  let format;
  if (opts.format !== undefined) {
    try {
      format = normalizeFormat(opts.format);
    } catch (err) {
      throw new UsageError(err.message);
    }
  }
  const config = loadExplicitConfig(root, opts.config);
  return {
    root,
    focus: opts.focus.length ? opts.focus : undefined,
    budget,
    format,
    include: opts.include.length ? opts.include : undefined,
    exclude: opts.exclude.length ? opts.exclude : undefined,
    maxFileBytes: resolveMaxFile(opts.maxFile),
    redact: opts.redact,
    gitignore: opts.gitignore,
    config,
  };
}

const SIGNAL_LABEL = {
  packed: 'packed',
  budget: 'budget',
  deselected: 'unused',
  'not-selected': 'unused',
};

function runList(opts, root, stdout) {
  const packOptions = buildPackOptions(opts, root);
  const { result } = pack({ ...packOptions, format: 'plain' });
  const withFocus = !!result.focus;
  const rows = result.allFiles.map((file) => ({
    flag: file.packed ? 'x' : ' ',
    state: SIGNAL_LABEL[file.reason] || 'unused',
    tokens: formatTokens(file.tokens),
    path: file.path,
    role: file.role,
    score: withFocus ? file.score.toFixed(2) : '',
  }));
  if (rows.length === 0) {
    stdout.write('No files found.\n');
    return 0;
  }
  const widths = {
    state: Math.max(...rows.map((r) => r.state.length)),
    tokens: Math.max(...rows.map((r) => r.tokens.length)),
    path: Math.max(...rows.map((r) => r.path.length)),
  };
  for (const row of rows) {
    let line = `[${row.flag}] ${row.state.padEnd(widths.state)}  ${row.tokens.padStart(widths.tokens)}  ${row.path.padEnd(widths.path)}  ${row.role}`;
    if (withFocus) line += `  score ${row.score}`;
    stdout.write(line + '\n');
  }
  const bits = [
    `${result.stats.packedFiles}/${result.stats.scannedFiles} files packed`,
    `~${formatTokens(result.stats.totalTokens)} tokens`,
  ];
  if (result.budget > 0) bits.push(`budget ${formatTokens(result.budget)}`);
  if (result.stats.redacted > 0) bits.push(`${result.stats.redacted} redacted`);
  if (result.focus) bits.push(`focus "${result.focus}"`);
  stdout.write(bits.join(' · ') + '\n');
  return 0;
}

function runTree(opts, root, stdout) {
  const packOptions = buildPackOptions(opts, root);
  const scanned = scan(packOptions.root, {
    gitignore: packOptions.gitignore !== false,
    include: packOptions.include,
    exclude: packOptions.exclude,
    maxFileBytes: packOptions.maxFileBytes,
  });
  const tree = renderTree(scanned.files.map((f) => f.path));
  stdout.write((tree || '(empty)') + '\n');
  return 0;
}

const INIT_TEMPLATE = {
  budget: 32000,
  format: 'markdown',
  redact: true,
  focus: '',
  include: [],
  exclude: [],
  maxFileBytes: 262144,
};

function runInit(opts, root, stdout) {
  const file = path.join(root, CONFIG_FILE);
  if (fs.existsSync(file) && !opts.force) {
    throw new UsageError(`${CONFIG_FILE} already exists in ${root}. Use --force to overwrite it.`);
  }
  fs.writeFileSync(file, JSON.stringify(INIT_TEMPLATE, null, 2) + '\n', 'utf8');
  stdout.write(`Wrote ${file}\n`);
  return 0;
}

async function runServe(opts, root, stdout, stderr) {
  const port = opts.port === undefined ? 4173 : Number(opts.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UsageError('--port must be an integer between 0 and 65535.');
  let started;
  try {
    started = await startServer({ root, port, host: opts.host || '127.0.0.1' });
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      stderr.write(`Port ${port} is already in use. Try --port <other>.\n`);
      return 1;
    }
    throw err;
  }
  stdout.write(`lunarpack playground → ${started.url}\n`);
  stdout.write(`root: ${path.resolve(root)}  (Ctrl+C to stop)\n`);
  const stop = () => {
    started.server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await new Promise(() => {});
  return 0;
}

async function runMcp(opts, root) {
  await startMcp(root);
  return 0;
}

/**
 * Run the CLI.
 * @param {string[]} argv
 * @param {{stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream, cwd?: string}} io
 * @returns {Promise<number>}
 */
async function main(argv, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    stderr.write(`${err.message}\n`);
    return 2;
  }

  if (opts.help) {
    stdout.write(HELP);
    return 0;
  }
  if (opts.version) {
    stdout.write(`lunarpack ${VERSION}\n`);
    return 0;
  }

  const root = path.resolve(io.cwd || process.cwd(), opts.path || '.');
  try {
    if (opts.command === 'serve') return await runServe(opts, root, stdout, stderr);
    if (opts.command === 'mcp') return await runMcp(opts, root);
    if (opts.command === 'init') return runInit(opts, root, stdout);

    if (opts.tree) return runTree(opts, root, stdout);
    if (opts.list) return runList(opts, root, stdout);

    const packOptions = buildPackOptions(opts, root);
    const { text, result } = pack(packOptions);
    if (opts.out) {
      const outPath = path.resolve(io.cwd || process.cwd(), opts.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, text, 'utf8');
      const bits = [
        `${result.stats.packedFiles} files`,
        `~${formatTokens(result.stats.totalTokens)} tokens`,
        `${result.bytes} bytes`,
      ];
      if (result.stats.redacted > 0) bits.push(`${result.stats.redacted} secrets redacted`);
      if (result.stats.omitted > 0) bits.push(`${result.stats.omitted} files omitted by budget`);
      stdout.write(`Wrote ${opts.out} (${bits.join(' · ')})\n`);
    } else {
      stdout.write(text);
    }
    return 0;
  } catch (err) {
    if (err instanceof UsageError) {
      stderr.write(`${err.message}\n`);
      return 2;
    }
    stderr.write(`lunarpack: ${err.message}\n`);
    return 1;
  }
}

module.exports = { main, parseArgs, buildPackOptions, UsageError, HELP, VERSION };
