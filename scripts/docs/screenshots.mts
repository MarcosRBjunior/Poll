// Prints do README (docs/img). As telas públicas vêm da produção; resultados e gestão vêm de
// um build local com o banco do teste de carga (10 mil respostas) e o Supabase local.
//
// Uso: npm run build && PORT=3100 npm run start (com DATABASE_URL do banco de carga), e então
//   BASE_URL=http://localhost:3100 DATABASE_URL=... TEST_SUPABASE_URL=... npx tsx scripts/docs/screenshots.mts
import { chromium } from "@playwright/test";
import { testSupabase } from "../../tests/fixtures/supabase-test-project";
import { loginAs } from "../../tests/e2e/session";
import { withDb } from "../../tests/e2e/survey-data";

const PROD = "https://poll-chi-six.vercel.app";
const LOCAL = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = "docs/img";
const SURVEY = "ferramentas-javascript-favoritas";
const LOAD = "carga-resultados";

const browser = await chromium.launch();
type P = Awaited<ReturnType<typeof browser.newPage>>;
/** Abre e espera o conteúdo de verdade (as páginas carregam por partes). */
async function open(page: P, url: string, ready: string) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByText(ready, { exact: false }).first().waitFor();
  await page.waitForTimeout(800);
}
const desktop = { viewport: { width: 1280, height: 860 }, colorScheme: "light" as const };

// Públicas, da produção.
const pub = await browser.newPage(desktop);
await open(pub, PROD, "Ferramentas JavaScript favoritas");
await pub.screenshot({ path: `${OUT}/vitrine.png` });
await open(pub, `${PROD}/s/${SURVEY}`, "Qual framework");
await pub.screenshot({ path: `${OUT}/responder.png` });
const phone = await browser.newPage({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
await open(phone, `${PROD}/s/${SURVEY}`, "Qual framework");
await phone.screenshot({ path: `${OUT}/responder-celular.png` });

// Resultados públicos com 10 mil respostas, do build local.
const results = await browser.newPage(desktop);
await open(results, `${LOCAL}/s/${LOAD}/results`, "Qual framework você mais usa?");
// Print da área visível: o de página inteira pega os gráficos no meio da animação.
await results.waitForTimeout(3000);
await results.screenshot({ path: `${OUT}/resultados.png` });

// Gestão: o administrador local passa a ser dono da pesquisa de carga.
const context = await browser.newContext(desktop);
const adminId = await loginAs(context, testSupabase.admin);
const surveyId = await withDb(async (db) => {
  const { rows } = await db.query(
    `UPDATE "Survey" SET "ownerId" = $1 WHERE slug = $2 RETURNING id`,
    [adminId, LOAD],
  );
  return rows[0].id as string;
});
const admin = await context.newPage();
await open(admin, `${LOCAL}/admin`, "Carga: ferramentas JavaScript");
await admin.screenshot({ path: `${OUT}/gestao.png` });
await open(admin, `${LOCAL}/admin/surveys/${surveyId}/edit`, "Editar pesquisa");
await admin.screenshot({ path: `${OUT}/construtor.png` });

await browser.close();
console.log("Prints salvos em", OUT);
