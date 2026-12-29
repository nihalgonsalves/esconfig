#!/usr/bin/env node
// PostToolUse (Edit|Write): format the edited file with oxfmt, then lint it
// with oxlint (in that order, so lint sees the formatted file), and pass any
// findings to Claude. Runs the project's own binaries directly, because pnpm
// startup adds up on every edit; falls back to `pnpm exec`.
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

type OxlintDiagnostic = {
  message: string;
  code?: string;
  severity: string;
  help?: string;
  filename: string;
  labels?: { span: { line: number; column: number } }[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const stringField = (value: unknown, key: string) => {
  const field = isRecord(value) ? value[key] : undefined;
  return typeof field === "string" ? field : undefined;
};

const tryParseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const isOxlintOutput = (value: unknown): value is { diagnostics: OxlintDiagnostic[] } =>
  isRecord(value) && Array.isArray(value["diagnostics"]);

const isInside = (dir: string, file: string) => {
  try {
    const rel = relative(realpathSync(dir), realpathSync(file));
    return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  } catch {
    return false;
  }
};

// Resolve from the edited file's folder, so in a monorepo the nearest
// package's oxfmt/oxlint wins, then any up to the root.
const resolveBin = (file: string, name: string) => {
  try {
    const pkgJsonPath = createRequire(file).resolve(`${name}/package.json`);
    const pkg: unknown = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    const bin = isRecord(pkg) ? pkg["bin"] : undefined;
    const binPath = typeof bin === "string" ? bin : stringField(bin, name);
    return binPath === undefined ? undefined : join(dirname(pkgJsonPath), binPath);
  } catch {
    return undefined;
  }
};

const run = (projectDir: string, file: string, name: string, args: string[]) => {
  const bin = resolveBin(file, name);
  const options = { cwd: projectDir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 } as const;
  const result =
    bin === undefined
      ? spawnSync("pnpm", ["exec", name, ...args], options)
      : spawnSync(process.execPath, [bin, ...args], options);
  if (result.error !== undefined) {
    return undefined;
  }
  const output = `${result.stdout}${result.stderr}`.trim();
  if (bin === undefined && result.status !== 0 && /command "?\S+"? not found/i.test(output)) {
    return undefined;
  }
  return { status: result.status, stdout: result.stdout, output };
};

const formatDiagnostic = (d: OxlintDiagnostic) => {
  const span = d.labels?.[0]?.span;
  const location = span ? `${d.filename}:${span.line}:${span.column}` : d.filename;
  const help = d.help ? ` (${d.help})` : "";
  return `${location} ${d.code ?? "oxlint"} ${d.severity}: ${d.message}${help}`;
};

const lint = (projectDir: string, file: string) => {
  const result = run(projectDir, file, "oxlint", [
    "--format=json",
    "--no-error-on-unmatched-pattern",
    file,
  ]);
  if (result === undefined) {
    return "";
  }
  const parsed = tryParseJson(result.stdout);
  // not oxlint's JSON, e.g. a config error: pass it on as is
  if (!isOxlintOutput(parsed)) {
    return result.output;
  }
  return parsed.diagnostics.map(formatDiagnostic).join("\n");
};

const main = () => {
  const input = tryParseJson(readFileSync(0, "utf8"));
  const projectDir = process.env["CLAUDE_PROJECT_DIR"] ?? stringField(input, "cwd");
  const file = stringField(isRecord(input) ? input["tool_input"] : undefined, "file_path");
  // leave files outside the project alone, e.g. ~/.claude/settings.json
  if (projectDir === undefined || file === undefined || !isInside(projectDir, file)) {
    return;
  }

  const context: string[] = [];

  // oxfmt prints "Finished in ..." even on success, so report only failures
  const fmt = run(projectDir, file, "oxfmt", ["--no-error-on-unmatched-pattern", file]);
  if (fmt !== undefined && fmt.status !== 0) {
    context.push(`oxfmt failed on ${file}:\n${fmt.output}`);
  }

  const findings = lint(projectDir, file);
  if (findings) {
    context.push(`oxlint findings:\n${findings}`);
  }

  if (context.length > 0) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: context.join("\n\n"),
        },
      }),
    );
  }
};

main();
