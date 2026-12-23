# luck-draw

럭키드로우 웹 페이지. 참가자와 경품을 넣고 원판을 돌려 당첨자를 뽑는다.

```bash
npm install
npm run dev      # 개발 서버
npm run build    # dist/에 정적 파일 생성
npm test
```

`dist/`는 웹 서버에 올려서 연다. 내 PC에서 볼 때는 `npm run preview`를 쓴다. `index.html`을 더블클릭하면 브라우저가 스크립트를 막아 빈 화면이 나온다.

명단과 결과는 쓰고 있는 브라우저에만 저장되며 외부로 나가지 않는다. 공용 PC에서는 행사가 끝난 뒤 "전부 지우기"로 지운다.

- 요구사항: [Requirement.md](Requirement.md)
- 디자인 기준: [DESIGN.md](DESIGN.md)
