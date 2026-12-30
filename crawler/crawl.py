#!/usr/bin/env python3
"""랑팡 월드 크롤러.

공식 채용 게시판과 뉴스 RSS에서 제목·날짜·링크만 수집해 data/items.json 으로 저장한다.
본문 전체를 복제하지 않고 원문 링크로 연결한다. 한 출처가 실패해도 나머지는 계속 수집하고,
전부 실패하면 기존 데이터를 그대로 둔다.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "items.json"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "RangpangWorld/1.0 (personal study hub; link collection only)"}
TIMEOUT = 20

# 분류 키워드
KEYWORDS = {
    "edu": ["교육행정", "교육공무원", "교육청", "교육부", "학교행정"],
    "gen": ["일반행정", "행정직", "행정 공무원", "지방공무원", "국가공무원"],
    "dis": ["장애인", "장애 구분", "장애구분", "편의제공", "제한경쟁"],
    "exam": ["기출", "시험문제", "정답", "출제", "시험일정", "합격선", "경쟁률"],
}
KEEP = ["공무원", "교육행정", "일반행정", "행정직", "장애인", "기출", "채용", "임용", "공고"]

# 공식 게시판 (제목 링크 수집)
BOARDS = [
    ("김포시청", "https://www.gimpo.go.kr/portal/selectBbsNttList.do?key=1007&bbsNo=288&searchCnd=all&deleteAt=N&pageUnit=10&searchCtgry=%5B%EA%B9%80%ED%8F%AC%EC%8B%9C%5D"),
    ("김포교육지원청", "https://www.gpoe.kr/gpoe/na/ntt/selectNttList.do?bbsId=5218&mi=9406"),
    ("김포 공공기관·유관기관", "https://m.gimpo.go.kr/gimpojob/selectBbsNttList.do?key=6309&bbsNo=288&searchCnd=all&deleteAt=N&pageUnit=10&searchCtgry=%5B%EC%9C%A0%EA%B4%80%EA%B8%B0%EA%B4%80%5D"),
    ("나라일터", "https://www.gojobs.go.kr/apmList.do?searchJobsecode=020"),
    ("정책브리핑 채용정보", "https://www.korea.kr/archive/recruitInfoList.do"),
    ("사이버국가고시센터", "https://www.gosi.kr"),
]

# 뉴스 RSS 검색어 (제목·링크만) + 검색어 기준 기본 분류
NEWS_QUERIES = [
    ("공무원 교육행정 채용 공고", ["edu"]),
    ("공무원 일반행정 채용 공고", ["gen"]),
    ("공무원 장애인 구분모집", ["dis"]),
    ("9급 공무원 기출문제", ["exam"]),
    ("7급 공무원 시험 일정", ["exam"]),
    ("교육행정직 공무원 시험", ["edu", "exam"]),
]


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read()


def classify(title: str, summary: str = "") -> list:
    text = title + " " + summary
    cats = [c for c, words in KEYWORDS.items() if any(w in text for w in words)]
    if not cats:
        cats = ["news"]
    elif "news" not in cats and any(w in text for w in ["공고", "채용", "소식", "발표"]):
        cats.append("news")
    return cats


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def parse_date(text: str) -> str:
    m = re.search(r"(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})", text or "")
    if not m:
        return ""
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"


class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self._href, self._text = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self._href = dict(attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._href:
            self.links.append((self._href, clean(" ".join(self._text))))
            self._href, self._text = None, []


def crawl_board(source: str, url: str) -> list:
    html = fetch(url).decode("utf-8", "ignore")
    parser = LinkParser()
    parser.feed(html)
    items = []
    for href, title in parser.links:
        if len(title) < 10 or not any(k in title for k in KEEP):
            continue
        if source.startswith("김포") and not any(k in title for k in ["채용", "공고", "임용", "모집", "구인", "기간제", "공무직", "행정", "인력풀"]):
            continue
        if source in ("김포시청", "김포 공공기관·유관기관") and not title.startswith("["):
            continue
        if href.startswith("javascript:") or href == "#":
            continue
        items.append({
            "title": title[:160],
            "url": urllib.parse.urljoin(url, href),
            "source": source,
            "date": parse_date(title),
            "deadline": "",
            "categories": sorted(set(classify(title)) | ({"edu"} if "교육" in source else set()) | ({"news"} if source.startswith("김포") else set())),
            "summary": "",
        })
    return items


def crawl_news(query: str, hint: list = None) -> list:
    q = urllib.parse.quote(query)
    url = f"https://news.google.com/rss/search?q={q}&hl=ko&gl=KR&ceid=KR:ko"
    root = ET.fromstring(fetch(url))
    items = []
    for node in root.iter("item"):
        title = clean(node.findtext("title", ""))
        link = clean(node.findtext("link", ""))
        if not title or not link:
            continue
        source = clean(node.findtext("source", "뉴스")) or "뉴스"
        date = ""
        pub = node.findtext("pubDate", "")
        try:
            date = datetime.strptime(pub, "%a, %d %b %Y %H:%M:%S %Z").strftime("%Y-%m-%d")
        except (ValueError, TypeError):
            date = parse_date(pub)
        items.append({
            "title": title[:160],
            "url": link,
            "source": source,
            "date": date,
            "deadline": "",
            "categories": sorted(set(classify(title)) | set(hint or [])),
            "summary": "",
        })
    return items[:15]


def main() -> int:
    collected, errors = [], []
    for source, url in BOARDS:
        try:
            got = crawl_board(source, url)
            print(f"[board] {source}: {len(got)}건")
            collected += got
        except Exception as e:  # 한 출처 실패가 전체를 막지 않게
            errors.append(f"{source}: {e}")
            print(f"[board] {source} 실패: {e}", file=sys.stderr)
    for query, hint in NEWS_QUERIES:
        time.sleep(3)  # 출처에 부담 주지 않게 간격 두기
        try:
            got = crawl_news(query, hint)
            print(f"[news] {query}: {len(got)}건")
            collected += got
        except Exception as e:
            errors.append(f"뉴스({query}): {e}")
            print(f"[news] {query} 실패: {e}", file=sys.stderr)

    # 한 출처가 실패해도 기존 자료가 사라지지 않게 이전 수집분과 합친다
    if OUT.exists():
        try:
            collected += json.loads(OUT.read_text(encoding="utf-8")).get("items", [])
        except (ValueError, OSError):
            pass

    # 최근 180일 자료만 유지 (날짜 없는 게시판 자료는 유지)
    cutoff = (datetime.now(KST) - timedelta(days=180)).strftime("%Y-%m-%d")
    collected = [it for it in collected if not it["date"] or it["date"] >= cutoff]

    # URL 기준 중복 제거, 최신순, 최대 200건
    seen, items = set(), []
    for it in sorted(collected, key=lambda x: x["date"], reverse=True):
        key = it["url"].split("#")[0]
        if key in seen:
            continue
        seen.add(key)
        items.append(it)
    items = items[:200]

    if not items:
        print("수집된 자료가 없어 기존 데이터를 유지합니다.", file=sys.stderr)
        return 1 if errors else 0

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "updated_at": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "count": len(items),
        "items": items,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"저장 완료: {OUT} ({len(items)}건)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
