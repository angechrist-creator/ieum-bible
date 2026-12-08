# 이음성경 (Ieum Bible) — 100% 정적 GitHub Pages 에디션

서버 없이 **GitHub Pages + 본체 브라우저 영구 저장(IndexedDB)**만으로 동작하는 말씀 연구 워크스페이스입니다.

## 주요 특징
- **서버 불필요 (100% 정적 웹 앱)**: GitHub Pages에 올리면 평생 무료·무제한·자동 HTTPS로 사용 가능
- **구약 외경 18권 & 성경사건연대기 2,020건 자체 내장**: 외부 API 없이 앱 내부 정적 데이터로 즉시 열람
- **개인 성경·원어·분해·관주·사전 파일 본체 영구 저장**:
  - 왼쪽 레일 → **데이터**에서 보유하신 `.bdb`(성경), `.cdb`(주석·관주·원어분해), `.sdb`(원어코드), `.dct`(원어사전), `.json` 파일을 드래그해 한 번만 등록하면 이 PC의 브라우저 `IndexedDB`에 영구 저장됩니다.
  - 등록한 파일은 외부 서버로 전혀 전송되지 않습니다.
- **지식 팩·설교·형광펜·밑줄 본체 영구 저장**: 대용량 지식 팩(`.zip`/`.json`)과 설교 원고도 `localStorage` 5MB 한계 없이 `IndexedDB`에 안전하게 보관됩니다.
- **이음오피스**: HWP 5.x · HWPX · DOCX · MD · TXT · PDF 열기 및 HWPX/MD 내보내기 · 로컬 설교 폴더 직접 저장 지원

## GitHub Pages 배포 방법 (3단계)

1. GitHub에 새 저장소를 만들고 이 폴더 내용을 `main` 브랜치에 푸시합니다.
2. GitHub 저장소 → **Settings** → **Pages** → **Build and deployment**의 Source를 **GitHub Actions**로 선택합니다.
3. `.github/workflows/deploy.yml`이 자동 실행되며 1~2분 뒤 `https://<아이디>.github.io/<저장소명>/` 주소로 바로 접속할 수 있습니다.

## 로컬 실행

```bash
npm install
npm run dev
```
