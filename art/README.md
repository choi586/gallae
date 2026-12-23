# 기본 제공 그림

앞부분 6장(p1~p6)과 학생이 고르는 그림 39장은 `v2/prompts/` 의 글로 Google Gemini 이미지 생성 API(gemini-3-pro-image)가 그렸다.

- `v2/raw/_key.png` : 그림체와 두 인물(서윤, 도현)을 정한 기준 그림. 나머지는 모두 이 그림을 참고로 넣어 그렸다.
- `v2/raw/` : API가 준 원본.
- `../src/assets/art/` : 앱에서 쓰는 파일(너비 1600 JPG), `t/` 는 고르는 화면용 작은 그림.
- 다시 그리려면 `v2/batch.json` 을 baoyu-image-gen 으로 돌리고 `sh v2/conv.sh`.
- 그림을 더하면 `../src/presets.tsx` 의 목록에 이름을 적는다.
- `prompts/`, `raw/`, `batch.json` 은 예전 그림(지금은 안 씀).
