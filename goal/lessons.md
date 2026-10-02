# 반복 작업 교훈 (세션 시작 때 다시 읽기)

한 줄씩: 무엇이 틀렸나 · 왜 · 다음엔 어떻게.

- 2026-10-03 · Docker Desktop이 "Secrets Engine engine.sock rename" 오류로 꺼짐 · 이전 실행이 남긴 소켓 파일(%LOCALAPPDATA%\docker-secrets-engine\engine.sock)이 Windows에서 지워지지 않음 · Docker 프로세스를 끈 뒤 `wsl -e rm -f /mnt/c/Users/<user>/AppData/Local/docker-secrets-engine/engine.sock`로 지우고 재시작.
- 2026-10-03 · .env.local의 값이 모두 비어 있었음(주석만 있음) · `KEY=   # 설명` 형식이라 값처럼 보임 · 값 존재 여부는 길이로 확인하고, 로컬 Supabase 키는 `supabase status`에서 읽는다.
- (E-track에서) Python heredoc 패치가 `\n`·백틱을 깨뜨림 · 패치 스크립트는 파일로 쓰고 raw string 사용.
- (E-track에서) Playwright 전체 실행이 메모리 부족으로 흔들림 · `--workers=1`.
- 2026-10-03 · seed.ts가 Windows에서 0xC0000409로 죽음 · fetch 핸들이 열린 채 process.exit() · 스크립트는 throw + process.exitCode로 끝낸다.
- 2026-10-03 · 시스템 Node가 20(nvm 전역)이라 supabase-js·type stripping 실패 · 이 프로젝트 명령은 PATH 앞에 nvm v24.18.0을 붙여 실행(전역 nvm 설정은 바꾸지 않음).
- 2026-10-03 · 매직링크 로그인 후 /login으로 되돌아감 · next dev의 request.url 호스트가 localhost라 127.0.0.1 쿠키를 잃음 · 리다이렉트는 Host 헤더 기준(sameOrigin)으로 만든다.
