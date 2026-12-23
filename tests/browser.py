"""Run after python lab.py drill. Optional --capture saves the README screenshot."""
import json
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 940})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto((ROOT / 'index.html').as_uri())
    expect(page.locator('.case')).to_have_count(7)
    if '--capture' in sys.argv and width == 1440:
        page.screenshot(path=ROOT / 'docs/dashboard.png', full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-id="web"]').click()
    expect(page.locator('#nodeInfo')).to_contain_text('10.42.70.20')
    for i, correct in enumerate([1, 0, 2, 1, 2, 0, 1]):
        page.locator('.case').nth(i).click()
        if i == 0:
            expect(page.locator('#metrics')).to_contain_text('Failover')
            page.locator('[data-action=back]').click()
            expect(page.locator('#metrics')).to_contain_text('ISP A')
            page.locator('.case').first.click()
        page.locator('[data-action=check]').click()
        page.locator('.option').nth((correct+1) % 3).click()
        expect(page.locator('.error')).to_contain_text('Belum tepat')
        page.locator('.option').nth(correct).click()
        page.locator('[data-action=verify]').click()
        expect(page.locator('.case.done')).to_have_count(i + 1)
    page.locator('[data-tab=policy]').click()
    expect(page.locator('tbody tr').filter(has_text='Guest').locator('td').nth(5)).to_have_text('Tolak')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-tab=proof]').click()
    def proof(utc, status):
        return json.dumps({'schema': 'nusait.local.v1', 'utc': utc,
                           'results': [200, 'refused', status, True]}).encode()

    for invalid in [b'bad', proof('2026-01-01T00:00:00Z', 500), proof('2026-02-31T12:00:00Z', 200)]:
        page.locator('#file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':invalid})
        expect(page.locator('#result')).to_contain_text('ditolak')
        page.locator('#file').set_input_files([])
    page.locator('#file').set_input_files(ROOT / 'results/evidence.json')
    expect(page.locator('#result')).to_contain_text('4/4 lulus')
    with page.expect_download() as report:
        page.locator('#export').click()
    text = report.value.path().read_text(encoding='utf-8')
    assert '7/7 selesai' in text and 'refused' in text and 'Ditolak:' in text
    page.locator('#reset').click()
    page.locator('dialog [value=yes]').click()
    expect(page.locator('.case.done')).to_have_count(0)
    assert not errors, errors
    page.close()
    print(f'{width}px: seven cases, recovery, policy, import, report, reset OK')


with sync_playwright() as playwright:
    chrome = playwright.chromium.launch(channel='chrome')
    for size in (1440, 390):
        exercise(chrome, size)
    chrome.close()
