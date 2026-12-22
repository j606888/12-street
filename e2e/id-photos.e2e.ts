import { devices, expect, test } from "@playwright/test";
import { cleanupE2eData } from "./helpers/cleanup";
import { FIXTURES } from "./helpers/order";
import { ADMIN_STORAGE_STATE, TEST_PREFIX } from "./helpers/state";

const NAME = `${TEST_PREFIX} 王小明`;

test.afterAll(async () => {
  await cleanupE2eData({ includeAdminUser: false }).catch(() => {});
});

test("shop shares ID photos, customer agrees and downloads, shop deletes", async ({
  browser,
}) => {
  const admin = await browser.newContext({ storageState: ADMIN_STORAGE_STATE });
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  try {
    const page = await admin.newPage();
    await page.goto("/admin/id-photos/new");
    await page.getByLabel("客人姓名").fill(NAME);
    await page.locator("input[type=file]").setInputFiles(FIXTURES);
    const sizes = page.getByRole("group", { name: /的尺寸$/ });
    await expect(sizes).toHaveCount(2);
    await sizes.nth(0).getByRole("button", { name: "大頭兩吋" }).click();
    await page
      .getByLabel(/的備註$/)
      .nth(0)
      .fill("護照用");

    // A photo without a size can't be shared
    const submit = page.getByRole("button", { name: "建立分享連結" });
    await expect(page.getByText("讀取中…")).toHaveCount(0);
    await submit.click();
    await expect(page.getByText("每張照片都要選尺寸")).toBeVisible();
    await sizes.nth(1).getByRole("button", { name: "一吋" }).click();
    await submit.click();
    await page.waitForURL(/\/admin\/id-photos\/[0-9a-f-]{36}\?created=1/);
    await expect(page.getByText("建立好了。")).toBeVisible();
    const url = await page.getByLabel("給客人的網址").inputValue();
    expect(url).toMatch(/\/p\/[A-Za-z0-9]{12}\?openExternalBrowser=1$/);

    // Links copied before the parameter existed: LINE's browser is sent on
    const old = url.replace(/\?.*/, "");
    const fromLine = await phone.request.get(old, {
      headers: { "user-agent": "Mozilla/5.0 (Linux; Android 15) Line/15.0.0" },
      maxRedirects: 0,
    });
    expect(fromLine.status()).toBe(307);
    expect(fromLine.headers().location).toContain("openExternalBrowser=1");

    // Neither a link-preview fetch nor the shop's own visit counts as opened
    await phone.request.get(url);
    const own = await admin.newPage();
    await own.goto(url);
    await expect(own.getByRole("dialog")).toBeVisible();
    await own.waitForLoadState("networkidle");
    await own.close();
    await page.reload();
    await expect(page.getByText("還沒打開過")).toBeVisible();

    // The photos aren't in the page in any form before the customer agrees
    const customer = await phone.newPage();
    const res = await customer.goto(url);
    expect(await res!.text()).not.toContain("id-photos/");
    await expect(customer.getByRole("dialog")).toBeVisible();
    await expect(customer.locator("main img")).toHaveCount(0);
    await customer.getByRole("button", { name: "我同意，看照片" }).click();
    const photo = customer.getByRole("img", { name: "大頭兩吋證件照" });
    await expect(photo).toBeVisible();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(customer.getByText("護照用")).toBeVisible();

    const [download] = await Promise.all([
      customer.waitForEvent("download"),
      customer.getByRole("button", { name: "儲存這張照片" }).first().click(),
    ]);
    expect(download.suggestedFilename()).toContain("大頭兩吋.jpg");

    // Every visit asks again
    await customer.reload();
    await expect(customer.getByRole("dialog")).toBeVisible();
    await expect(customer.locator("main img")).toHaveCount(0);

    // Back at the shop: the last visit shows, then two-step bulk delete
    await page.goto(`/admin/id-photos?q=${encodeURIComponent(TEST_PREFIX)}`);
    const row = page.getByRole("row", { name: new RegExp("王小明") });
    await expect(row.getByText(/^最後打開 /)).toBeVisible();
    await row.getByRole("checkbox").check();
    await expect(page.getByText("已選 1 位客人，共 2 張照片")).toBeVisible();
    await page.getByRole("button", { name: "刪除選取的照片" }).click();
    await page.getByRole("button", { name: "確定刪除" }).click();
    await expect(row).toHaveCount(0);

    await customer.reload();
    await expect(
      customer.getByRole("heading", { name: "這個連結已經失效" }),
    ).toBeVisible();
  } finally {
    await admin.close();
    await phone.close();
  }
});
