"""Browser integration with synthetic microphone and mocked AI responses."""
import os
from playwright.sync_api import sync_playwright, expect
from voice_browser_smoke import check


def autofill_and_preview(page):
    body = {"fields":{"companyName":"Infosys","technicalQuestions":"Trees poocha."},"onlineSections":["General Coding"]}
    page.route("**/api/voice/autofill", lambda route: route.fulfill(json=body))
    company = page.locator('[name="companyName"]')
    company.fill("Manual company")
    page.get_by_role("button",name="Fill empty fields").click()
    expect(company).to_have_value("Manual company")
    technical = page.locator('[name="technicalQuestions"]')
    expect(technical).to_have_value("Trees poocha.")
    expect(page.get_by_label("General Coding",exact=True)).to_be_checked()
    technical.fill("My corrected question")
    page.route("**/api/voice/autofill",lambda route:route.fulfill(status=503,json={"detail":"Try later"}))
    page.get_by_role("button",name="Fill empty fields").click()
    expect(page.get_by_text("Try later",exact=True)).to_be_visible()
    expect(technical).to_have_value("My corrected question")
    expect(page.get_by_text("Response Preview — Not Submitted")).to_have_count(0)
    narrative = page.locator('[name="experience"]').input_value()
    page.get_by_role("button",name="Preview Response").click()
    preview = page.get_by_role("status",name="Placement experience response preview")
    expect(preview).to_contain_text("My corrected question")
    expect(preview).to_contain_text(narrative)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("VOICE_BROWSER_CHANNEL","chromium"),
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        for width in (390,1280):
            page = browser.new_page(viewport={"width":width,"height":800})
            check(page)
            autofill_and_preview(page)
            page.close()
        page = browser.new_page()
        page.goto(os.environ["VOICE_BROWSER_URL"])
        preview_button = page.get_by_role("button", name="Preview Response")
        preview_button.click()
        expect(page.get_by_text("Add a recollection or a form detail to preview your response.")).to_be_visible()
        page.locator('[name="experience"]').fill("Maybe SQL joins, exact question yaad nahi.")
        preview_button.click()
        expect(page.get_by_role("status", name="Placement experience response preview")).to_contain_text("Maybe SQL joins, exact question yaad nahi.")
        page.close()
        page = browser.new_page()
        page.route("**/api/voice/limits",lambda r:r.fulfill(json={"max_seconds":120,"max_bytes":4000000}))
        page.route("**/api/voice/transcribe",lambda r:r.fulfill(status=503,json={"detail":"Provider unavailable"}))
        page.goto(os.environ["VOICE_BROWSER_URL"])
        field = page.locator("textarea[name=experience]")
        field.fill("My notes.")
        page.get_by_role("button",name="Speak your experience").click()
        expect(page.get_by_role("button",name="Pause",exact=True)).to_be_visible()
        page.wait_for_timeout(400)
        page.get_by_role("button",name="Stop",exact=True).click()
        expect(page.get_by_role("button",name="Retry transcription")).to_be_visible()
        expect(field).to_have_value("My notes.")
        page.route("**/api/voice/transcribe",lambda r:r.fulfill(json={"raw_transcript":"SQL joins","uncertain_segments":[]}))
        page.route("**/api/voice/refine",lambda r:r.fulfill(status=503,json={"detail":"Try later"}))
        page.get_by_role("button",name="Retry transcription").click()
        expect(field).to_have_value("My notes. SQL joins")
        page.close()
        page = browser.new_page()
        page.route("**/api/voice/limits",lambda route:route.fulfill(json={"max_seconds":120,"max_bytes":4000000}))
        page.add_init_script("navigator.mediaDevices.getUserMedia = async () => {throw new DOMException('Denied','NotAllowedError')}")
        page.goto(os.environ["VOICE_BROWSER_URL"])
        page.get_by_role("button",name="Speak your experience").click()
        expect(page.get_by_text("Microphone permission denied.",exact=False)).to_be_visible()
        page.locator('[name="companyName"]').fill("Manual entry still works")
        browser.close()
