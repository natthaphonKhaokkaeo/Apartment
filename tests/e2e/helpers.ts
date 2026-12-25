import {expect,type Page} from "@playwright/test";

/** The navigation is a closed drawer on narrow screens, so open it before using it. */
export async function openNavigation(page:Page){
 const nav=page.getByRole("navigation",{name:"เมนูหลัก"});
 await expect(page.locator(".topbar")).toBeVisible();
 if(!await nav.isVisible())await page.getByRole("button",{name:"เมนู",exact:true}).click();
 await expect(nav).toBeVisible();
 return nav;
}
