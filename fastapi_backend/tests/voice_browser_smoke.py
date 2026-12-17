"""Run with the frontend dev server or set VOICE_BROWSER_URL. Uses synthetic audio and test HTTP responses."""
import os
from playwright.sync_api import sync_playwright, expect


def check(page):
    page.route("**/api/voice/limits",lambda route:route.fulfill(json={"max_seconds":120,"max_bytes":4000000}))
    def recorded(route):
        assert route.request.post_data_buffer[:4] == b"RIFF"
        route.fulfill(json={"raw_transcript":"hmm trees poocha","language":"hindi","uncertain_segments":[]})
    page.route("**/api/voice/transcribe",recorded)
    page.route("**/api/voice/refine",lambda route:route.fulfill(json={"cleaned_transcript":"Trees poocha.","ambiguities":[]}))
    page.goto(os.getenv("VOICE_BROWSER_URL","http://localhost:5173/share-experience"))
    field=page.locator("textarea[name=experience]")
    field.fill("Earlier round.")
    for label in ("Speak","Record again"):
        page.get_by_role("button",name=label).click()
        page.get_by_role("button",name="Pause",exact=True).click()
        page.get_by_role("button",name="Resume",exact=True).click()
        page.wait_for_timeout(400)
        page.get_by_role("button",name="Stop Recording",exact=True).click()
        expect(page.get_by_role("button",name="Record again")).to_be_visible()
    expect(field).to_have_value("Earlier round. Trees poocha. Trees poocha.")
    page.get_by_text("Original transcript",exact=True).click()
    page.get_by_role("button",name="Undo formatting").click()
    expect(field).to_have_value("Earlier round. Trees poocha. hmm trees poocha")
    page.get_by_role("button",name="Record again").click()
    page.get_by_role("button",name="Cancel recording").click()
    expect(field).to_have_value("Earlier round. Trees poocha. hmm trees poocha")
    previous = field.input_value()
    mic = page.get_by_role("button", name="Record again")
    mic.hover()
    page.mouse.down()
    expect(page.get_by_role("button", name="Release to stop")).to_be_visible()
    page.wait_for_timeout(600)
    page.mouse.move(2, 2)
    page.mouse.up()
    expect(field).to_have_value(previous + " Trees poocha.")
    mic.hover()
    page.mouse.down()
    page.wait_for_timeout(500)
    page.keyboard.press("Escape")
    page.mouse.up()
    expect(mic).to_be_visible()
    expect(field).to_have_value(previous + " Trees poocha.")



if __name__=="__main__":
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(channel=os.getenv("VOICE_BROWSER_CHANNEL","msedge"),
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        for width in (390,1280):
            page=browser.new_page(viewport={"width":width,"height":800})
            check(page)
            page.close()
        browser.close()
