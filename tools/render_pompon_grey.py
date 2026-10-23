#!/usr/bin/env python3
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright
async def main():
    base=sys.argv[1]; out=Path(sys.argv[2] if len(sys.argv)>2 else 'tools/pompon-renders'); out.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as p:
        browser=await p.chromium.launch(
            executable_path='/usr/bin/google-chrome',
            headless=True,
            args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],
        )
        page=await browser.new_page(viewport={'width':800,'height':800})
        for view in ('front','side','stem'):
            await page.goto(base.rstrip('/')+'/tools/pompon-grey.html?view='+view)
            await page.wait_for_function('window.__pomponReady === true')
            await page.screenshot(path=str(out/(view+'.png')))
        await browser.close()
asyncio.run(main())
