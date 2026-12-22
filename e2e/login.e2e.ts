import { expect, test, type Page } from "@playwright/test";

/** Clicks a login button and returns the LINE URL it leads to, without opening LINE. */
async function lineUrlFrom(page: Page, button: string) {
  const request = page.waitForRequest(/^https:\/\/access\.line\.me\//);
  await page.getByRole("button", { name: button }).click();
  return new URL((await request).url());
}

test("a login that comes back without our cookies explains itself and offers web login", async ({
  page,
  browser,
}) => {
  await page.route(/^https:\/\/access\.line\.me\//, (r) => r.abort());
  await page.goto("/admin/id-photos");
  const appLogin = await lineUrlFrom(page, "用 LINE 登入");
  expect(appLogin.searchParams.has("disable_auto_login")).toBe(false);

  // Private browsing: the LINE app returns to a tab that shares no cookies
  const otherTab = await browser.newContext();
  const back = await otherTab.newPage();
  await back.route(/^https:\/\/access\.line\.me\//, (r) => r.abort());
  const state = appLogin.searchParams.get("state");
  await back.goto(`/api/auth/callback/line?code=e2e&state=${state}`);

  await expect(back.getByText("剛剛沒有登入成功")).toBeVisible();
  expect(new URL(back.url()).pathname).toBe("/login");
  expect(new URL(back.url()).searchParams.get("next")).toBe("/admin/id-photos");
  await back.setViewportSize({ width: 390, height: 844 });
  await back.screenshot({ path: test.info().outputPath("login-failed.png") });

  const webLogin = await lineUrlFrom(back, "改用網頁登入");
  expect(webLogin.searchParams.get("disable_auto_login")).toBe("true");
  await otherTab.close();
});

test("an unknown login state lands on the login page with the explanation", async ({
  page,
}) => {
  await page.goto("/api/auth/callback/line?code=e2e&state=gone");
  await expect(page.getByText("剛剛沒有登入成功")).toBeVisible();
});

test("cancelling in LINE says so and doesn't offer web login", async ({
  page,
}) => {
  await page.goto("/login?next=/order&error=access_denied");
  await expect(page.getByText("你剛剛取消了 LINE 登入")).toBeVisible();
  await expect(page.getByRole("button", { name: "改用網頁登入" })).toHaveCount(
    0,
  );
});
