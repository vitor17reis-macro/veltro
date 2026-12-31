import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { withAlpha } from "../src/utils/colorUtils.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("v2.2.1 — withAlpha() converte hex (#rrggbb, #rgb, #rrggbbaa), CSS var() e rgb/rgba com segurança", () => {
  assert.equal(withAlpha("#38BDF8", 18), "#38BDF82e");
  assert.equal(withAlpha("#0f0", 50), "#00ff0080");
  assert.equal(withAlpha("#10b981cc", 25), "#10b98140");
  assert.equal(
    withAlpha("var(--v-cyan)", 18),
    "color-mix(in srgb, var(--v-cyan) 18%, transparent)"
  );
  assert.equal(
    withAlpha("rgb(34, 211, 238)", 40),
    "color-mix(in srgb, rgb(34, 211, 238) 40%, transparent)"
  );
  assert.equal(
    withAlpha("rgba(34, 211, 238, 0.9)", 12),
    "color-mix(in srgb, rgba(34, 211, 238, 0.9) 12%, transparent)"
  );
  assert.equal(withAlpha("#38BDF8", 0), "#38BDF800");
  assert.equal(withAlpha("#38BDF8", 100), "#38BDF8ff");
  assert.equal(withAlpha("#38BDF8", 150), "#38BDF8ff");
  assert.equal(withAlpha("#38BDF8", -10), "#38BDF800");
  assert.equal(withAlpha("", 20), "transparent");
  assert.equal(withAlpha(null, 20), "transparent");
  assert.equal(withAlpha(undefined, 20), "transparent");
  assert.equal(withAlpha("#38BDF8", Number.NaN), "#38BDF8ff");
});

test("v2.2.1 — PageHeader sem WebkitBackgroundClip/WebkitTextFillColor e PageShell com paddingBottom >= 80", () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, "src/components/ui/index.js"), "utf8");

  const pageHeaderIdx = uiSrc.indexOf("export function PageHeader");
  assert.ok(pageHeaderIdx !== -1, "PageHeader não encontrado em src/components/ui/index.js");
  const pageHeaderBlock = uiSrc.slice(pageHeaderIdx);
  assert.equal(
    /WebkitBackgroundClip|WebkitTextFillColor/.test(pageHeaderBlock),
    false,
    "PageHeader não deve usar WebkitBackgroundClip nem WebkitTextFillColor: transparent"
  );

  const pageShellMatch = uiSrc.match(
    /export function PageShell[\s\S]*?padding:\s*`\$\{T\.sp\(\d+\)\}px \$\{T\.sp\(\d+\)\}px \$\{T\.sp\((\d+)\)\}px`/
  );
  assert.ok(pageShellMatch, "PageShell padding shorthand não encontrado");
  const padBottom = Number(pageShellMatch[1]);
  assert.ok(
    padBottom >= 80,
    `PageShell paddingBottom (${padBottom}px) deve ser >= 80px para não colidir com o botão Copiloto`
  );
});

test("v2.2.1 — ToastContext no topo (sem colisão com Copiloto) e hierarquia z-index/blur limpa", () => {
  const toastSrc = fs.readFileSync(path.join(ROOT, "src/context/ToastContext.js"), "utf8");
  assert.equal(/bottom:\s*76/.test(toastSrc), false, "ToastContext não deve usar bottom: 76");
  assert.equal(/top:\s*44/.test(toastSrc), true, "ToastContext deve ancorar no topo (top: 44)");

  const confirmSrc = fs.readFileSync(path.join(ROOT, "src/components/ConfirmModal.js"), "utf8");
  const confirmZ = confirmSrc.match(/zIndex:\s*(\d+)/);
  assert.ok(confirmZ && Number(confirmZ[1]) >= 4500, "ConfirmModal deve ter zIndex >= 4500 (acima de modais 3000-4000)");

  const monthPickerSrc = fs.readFileSync(path.join(ROOT, "src/components/VeltroMonthPicker.js"), "utf8");
  const monthZ = monthPickerSrc.match(/zIndex:\s*(\d+)/);
  assert.ok(monthZ && Number(monthZ[1]) >= 6500, "VeltroMonthPicker deve ter zIndex >= 6500 (acima do CopilotDrawer 6000)");

  const cssSrc = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
  const veltroCardMatch = cssSrc.match(/\.veltro-card\s*\{[\s\S]*?\}/);
  assert.ok(veltroCardMatch, ".veltro-card não encontrada em src/index.css");
  assert.equal(
    /backdrop-filter/.test(veltroCardMatch[0]),
    false,
    ".veltro-card não deve aplicar backdrop-filter permanente em superfícies de grelha"
  );
});

test("v2.2.1 — VeltroDatePicker aplica flip-up e clamping vertical dentro da viewport", () => {
  const dpSrc = fs.readFileSync(path.join(ROOT, "src/components/VeltroDatePicker.js"), "utf8");
  assert.equal(/window\.innerHeight/.test(dpSrc), true, "VeltroDatePicker deve validar window.innerHeight para não sair da viewport");
  assert.equal(/fitsBelow/.test(dpSrc), true, "VeltroDatePicker deve suportar abertura para cima (flip-up) quando não cabe em baixo");
});
