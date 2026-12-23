// Sinh kiểu TypeScript cho frontend từ prisma/schema.prisma (chỉ trường vô hướng + enum)
import { readFileSync, writeFileSync } from "fs";
const [schemaPath, outPath] = process.argv.slice(2);
const src = readFileSync(schemaPath, "utf8");
const enums = {};
for (const m of src.matchAll(/enum (\w+) \{([^}]*)\}/g)) {
  enums[m[1]] = m[2].split("\n").map((l) => l.replace(/\/\/.*$/, "").trim()).filter(Boolean);
}
const scalar = { String: "string", Int: "number", Float: "number", Boolean: "boolean", DateTime: "Date", Json: "unknown" };
let out = "// Tự sinh từ backend/prisma/schema.prisma – kiểu dữ liệu API trả về (ngày giờ được chuyển thành Date).\n// Chạy lại: node scripts/gen-types.mjs ../backend/prisma/schema.prisma src/types/models.ts\n\n";
for (const [n, vals] of Object.entries(enums)) out += `export type ${n} = ${vals.map((v) => JSON.stringify(v)).join(" | ")};\n`;
out += "\n";
for (const m of src.matchAll(/model (\w+) \{([^}]*)\}/g)) {
  out += `export type ${m[1]} = {\n`;
  for (const line of m[2].split("\n")) {
    const l = line.replace(/\/\/.*$/, "").trim();
    if (!l || l.startsWith("@@")) continue;
    const mm = l.match(/^(\w+)\s+(\w+)(\[\])?(\?)?/);
    if (!mm) continue;
    const [, name, type, arr, opt] = mm;
    let ts = scalar[type] ?? (enums[type] ? type : null);
    if (!ts) continue; // quan hệ – trang tự khai báo khi cần
    if (arr) ts = `${ts}[]`;
    if (opt) ts = `${ts} | null`;
    if (name === "passwordHash" || name === "storageKey") continue; // không bao giờ gửi ra frontend
    out += `  ${name}: ${ts};\n`;
  }
  out += "};\n\n";
}
writeFileSync(outPath, out);
console.log("ok", Object.keys(enums).length, "enums");
