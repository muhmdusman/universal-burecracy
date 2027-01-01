from clearpath_pipeline.crawl.fetcher import FetchResult, looks_like_challenge


def test_202_is_a_challenge():
    assert looks_like_challenge(202, b"<html>" + b"x" * 3000 + b"</html>")


def test_small_waf_page_is_a_challenge():
    assert looks_like_challenge(200, b"<html><script src='/awswaf/challenge.js'></script></html>")


def test_real_page_is_not_a_challenge():
    assert not looks_like_challenge(200, b"<html><body>" + b"Visa fees are due in PKR. " * 2000 + b"</body></html>")


def test_fetch_result_ok_rejects_challenges():
    r = FetchResult("u", "u", 202, b"x" * 5000, "text/html", "httpx")
    assert not r.ok


def test_reader_proxy_upstream_status_is_parsed():
    from clearpath_pipeline.crawl.fetcher import proxied_upstream_status

    body = b"Title: Attention Required! | Cloudflare\n\nWarning: Target URL returned error 403: Forbidden\nMarkdown Content:\n..."
    assert proxied_upstream_status(body) == 403
    assert proxied_upstream_status(b"Title: ok\nMarkdown Content:\nhello") is None
