"""Browser integration with synthetic microphone and mocked AI responses."""
import os
from playwright.sync_api import sync_playwright, expect
from voice_browser_smoke import check


def submit_experience(page):
    requests = []

    def capture(route):
        requests.append(route.request)
        route.fulfill(json={"accepted": len(requests) > 1})

    page.route("**/api/feedback", capture)
    expect(page.locator("form section")).to_have_count(2)
    expect(page.locator("form input")).to_have_count(7)
    page.locator('[name="companyName"]').fill("Manual entry")
    field = page.locator('[name="experience"]')
    field.fill("SQL joins")
    button = page.get_by_role("button", name="Submit Experience")
    button.click()
    expect(page.get_by_role("alert")).to_be_visible()
    expect(field).to_have_value("SQL joins")
    button.click()
    expect(page.get_by_text("Thank you for sharing your experience!")).to_be_visible()
    assert len(requests) == 2
    assert requests[0].headers["idempotency-key"] == requests[1].headers["idempotency-key"]
    assert requests[0].post_data_json["experience"] == "SQL joins"


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("VOICE_BROWSER_CHANNEL","chromium"),
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        for width in (390,1280):
            page = browser.new_page(viewport={"width":width,"height":800})
            check(page)
            submit_experience(page)
            page.close()
        page = browser.new_page()
        page.goto(os.environ["VOICE_BROWSER_URL"])
        page.route("**/api/feedback", lambda route: route.abort())
        page.get_by_role("button", name="Submit Experience").click()
        expect(page.locator("textarea:invalid")).to_have_count(1)
        page.close()
        page = browser.new_page()
        page.route("**/api/voice/limits",lambda r:r.fulfill(json={"max_seconds":120,"max_bytes":4000000}))
        page.route("**/api/voice/transcribe",lambda r:r.fulfill(status=503,json={"detail":"Provider unavailable"}))
        page.goto(os.environ["VOICE_BROWSER_URL"])
        field = page.locator("textarea[name=experience]")
        field.fill("My notes.")
        page.get_by_role("button",name="Speak").click()
        expect(page.get_by_role("button",name="Pause",exact=True)).to_be_visible()
        page.wait_for_timeout(400)
        page.get_by_role("button",name="Stop Recording",exact=True).click()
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
        page.get_by_role("button",name="Speak").click()
        expect(page.get_by_text("Microphone permission denied.",exact=False)).to_be_visible()
        page.locator('[name="companyName"]').fill("Manual entry still works")
        browser.close()
