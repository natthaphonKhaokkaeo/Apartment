import {expect,type Page} from "@playwright/test";

/** The navigation is a closed drawer on narrow screens, so open it before using it. */
export async function openNavigation(page:Page){
 const nav=page.getByRole("navigation",{name:"เมนูหลัก"});
 await expect(page.locator(".topbar")).toBeVisible();
 // Ask the button, not the drawer: the drawer still counts as visible while it slides shut.
 const toggle=page.getByRole("button",{name:"เมนู",exact:true});
 if(await toggle.isVisible())await toggle.click();
 await expect(nav).toBeVisible();
 return nav;
}
