"""Search the web using the open-source DDGS metasearch library."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlsplit, urlunsplit

from ddgs import DDGS

ENGINES = ("bing", "brave", "duckduckgo", "mojeek", "yahoo")


def search_engine(query, engine, limit):
    return DDGS(timeout=20).text(query, max_results=limit, backend=engine)


def url_key(url):
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return None
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path.rstrip("/"), parts.query, ""))


def main():
    parser = argparse.ArgumentParser(description="Search the web and save results as JSON.")
    parser.add_argument("query", nargs="?", help="Search query; prompted for if omitted")
    parser.add_argument("--output", default="search-results.json", help="Output JSON file")
    parser.add_argument("--limit", type=int, default=70, help="Maximum number of results (default: 70)")
    parser.add_argument("--news", action="store_true", help="Search Google News instead of web pages")
    parser.add_argument("--country", default="IN", help="News edition country code (default: IN)")
    args = parser.parse_args()
    query = args.query or input("Search query: ").strip()
    if not query:
        parser.error("a search query is required")
    if args.limit < 1:
        parser.error("--limit must be positive")
    if args.news:
        from google_search.news import search as search_news

        feed = search_news(query, country=args.country, limit=args.limit)
        with open(args.output, "w", encoding="utf-8") as output:
            json.dump(feed, output, ensure_ascii=False, indent=2)
        print(f"Saved {len(feed['articles'])} news results to {args.output}")
        if len(feed["articles"]) < args.limit:
            print(f"Requested {args.limit}; the news feed returned fewer results.")
        for article in feed["articles"]:
            print(f"\n{article['title']}\n{article['link']}")
        return
    results, seen, failures = [], set(), []
    with ThreadPoolExecutor(max_workers=len(ENGINES)) as pool:
        pending = {pool.submit(search_engine, query, engine, args.limit): engine for engine in ENGINES}
        for future in as_completed(pending):
            engine = pending[future]
            try:
                found = future.result()
            except Exception as exc:
                failures.append(f"{engine}: {exc}")
                continue
            for item in found:
                key = url_key(item.get("href", ""))
                if key and key not in seen and len(results) < args.limit:
                    seen.add(key)
                    results.append(item)
    with open(args.output, "w", encoding="utf-8") as output:
        json.dump(results, output, ensure_ascii=False, indent=2)
    print(f"Saved {len(results)} results to {args.output}")
    if len(results) < args.limit:
        print(f"Requested {args.limit}; search providers returned fewer unique, usable links.")
    if failures:
        print("Search engines unavailable: " + "; ".join(failures))
    for item in results:
        print(f"\n{item['title']}\n{item['href']}")


if __name__ == "__main__":
    main()
