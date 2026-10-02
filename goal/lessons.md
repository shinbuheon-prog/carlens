# 반복 작업 교훈 (세션 시작 때 다시 읽기)

한 줄씩: 무엇이 틀렸나 · 왜 · 다음엔 어떻게.

- 2026-10-03 · Docker Desktop이 "Secrets Engine engine.sock rename" 오류로 꺼짐 · 이전 실행이 남긴 소켓 파일(%LOCALAPPDATA%\docker-secrets-engine\engine.sock)이 Windows에서 지워지지 않음 · Docker 프로세스를 끈 뒤 `wsl -e rm -f /mnt/c/Users/<user>/AppData/Local/docker-secrets-engine/engine.sock`로 지우고 재시작.
- 2026-10-03 · .env.local의 값이 모두 비어 있었음(주석만 있음) · `KEY=   # 설명` 형식이라 값처럼 보임 · 값 존재 여부는 길이로 확인하고, 로컬 Supabase 키는 `supabase status`에서 읽는다.
- (E-track에서) Python heredoc 패치가 `\n`·백틱을 깨뜨림 · 패치 스크립트는 파일로 쓰고 raw string 사용.
- (E-track에서) Playwright 전체 실행이 메모리 부족으로 흔들림 · `--workers=1`.
