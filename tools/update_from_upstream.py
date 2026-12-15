#!/usr/bin/env python3
"""원본 채점표(moduefe-apps/haeinmanse)의 문제 데이터를 가져와 js/problems.js 를 만듭니다.

  python tools/update_from_upstream.py          GitHub에서 최신 원본을 받아 upstream/index.html 을 갈아 끼우고
                                                js/problems.js 를 다시 만듭니다.
  python tools/update_from_upstream.py --local  이미 받아 둔 upstream/index.html 로 js/problems.js 만 다시 만듭니다.

내가 만든 스터디 문제와 기출 항목 수정은 브라우저(그리고 내보낸 파일)에 따로 저장되므로
이 스크립트를 돌려도 사라지지 않습니다.
"""
import pathlib
import sys
import urllib.request

RAW_URL = "https://raw.githubusercontent.com/moduefe-apps/haeinmanse/main/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
UPSTREAM = ROOT / "upstream" / "index.html"
OUT = ROOT / "js" / "problems.js"

# 원본 index.html 안에서 문제 데이터가 시작하고 끝나는 표시
START = "/* ===== 문제 데이터"
END = "const PROBLEMS = {};"

HEADER = (
    "/* 자동 생성 파일입니다. 직접 고치지 마세요.\n"
    "   tools/update_from_upstream.py 가 upstream/index.html(원본)에서 문제 데이터 부분만 그대로 옮겨 옵니다.\n"
    "   기출 항목을 바꾸려면 채점표 화면의 '항목 수정'을 쓰세요. */\n\n"
)


def main() -> None:
    if "--local" not in sys.argv:
        with urllib.request.urlopen(RAW_URL, timeout=30) as resp:
            data = resp.read()
        data.decode("utf-8")  # 깨진 파일이면 여기서 멈춤
        UPSTREAM.parent.mkdir(exist_ok=True)
        UPSTREAM.write_bytes(data)
        print(f"원본을 받았어요: {UPSTREAM.relative_to(ROOT)} ({len(data):,} bytes)")

    html = UPSTREAM.read_text(encoding="utf-8")
    try:
        start = html.index(START)
        end = html.index(END, start)
    except ValueError:
        sys.exit("원본 구조가 바뀌어서 문제 데이터를 찾지 못했어요. js/problems.js 는 그대로 두었어요.")

    block = html[start:end].rstrip() + "\n"
    if "const LIST" not in block:
        sys.exit("원본에서 LIST 를 찾지 못했어요. js/problems.js 는 그대로 두었어요.")

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(HEADER + block, encoding="utf-8", newline="\n")
    cho = block.count('id:"c')
    yu = block.count('id:"y')
    print(f"js/problems.js 를 만들었어요: 초등 {cho}문항 (유아 {yu}문항은 화면에서 숨김)")


if __name__ == "__main__":
    main()
