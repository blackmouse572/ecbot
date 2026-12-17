// Builds the marketing post prompts with apps/api's own code, so the eval
// tests the prompts that ship: suggestPrompt (Gợi ý), parseSuggestions,
// marketingPostVariantPrompt (Soạn bài) and each channel's text limit. TypeScript is transpiled on require
// with the repo's typescript; `@app/*` and `src/*` map to apps/api/src.
// stdin: {"api": "<apps/api dir>", "jobs": [{"op": "suggest"|"variant"|"parse"|"limits", ...}]}
// stdout: one result per job.
const fs = require("fs");
const path = require("path");
const Module = require("module");

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const api = path.resolve(input.api);
const src = path.join(api, "src");
const ts = require(require.resolve("typescript", { paths: [api] }));

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  // `request` is an import specifier from apps/api's own source, not user input.
  // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  if (request.startsWith("@app/")) request = path.join(src, request.slice(5));
  // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  else if (request.startsWith("src/")) request = path.join(api, request);
  return resolve.call(this, request, parent, ...rest);
};
require.extensions[".ts"] = (module, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(out.outputText, filename);
};

const util = path.join(src, "modules/marketing/utils");
const suggest = require(path.join(util, "marketing-post-suggest.util.ts"));
const variant = require(
  path.join(util, "marketing-post-variant-prompt.util.ts"),
);
const constants = require(
  path.join(src, "modules/marketing/constants/marketing-post.constant.ts"),
);

const out = input.jobs.map((job) => {
  if (job.op === "suggest") {
    return suggest.suggestPrompt(
      job.ctx,
      job.count,
      job.sources,
      job.avoid ?? null,
      job.maxText,
    );
  }
  if (job.op === "variant") {
    return variant.marketingPostVariantPrompt(
      job.shopName,
      job.platform,
      job.input,
    );
  }
  if (job.op === "limits") {
    const limits = constants.MARKETING_POST_PLATFORM_LIMIT;
    return Object.fromEntries(
      Object.entries(limits).map(([p, l]) => [p, l.maxText]),
    );
  }
  if (job.op === "parse") {
    return suggest.parseSuggestions(job.answer, job.count, job.maxText);
  }
  throw new Error(`unknown op ${job.op}`);
});
process.stdout.write(JSON.stringify(out));
