// evaluation/team_queries.json v2와 같은 합성 회귀 질문이다.
export const teamEval = [
  {
    "q": "문헌 수집 배치가 멈추면 어떻게 해요?",
    "route": "answer",
    "card": "a1",
    "field": [
      "steps",
      "cautions",
      "rule"
    ]
  },
  {
    "q": "문헌 검색 결과는 어디서 확인하나요?",
    "route": "answer",
    "card": "a1",
    "field": [
      "files",
      "next",
      "steps"
    ]
  },
  {
    "q": "스크리닝 임계값을 바꾸려면 누구 확인이 필요해요?",
    "route": "answer",
    "card": "a2",
    "field": [
      "approver",
      "rule",
      "cautions"
    ]
  },
  {
    "q": "스크리닝 임계값은 언제 점검해요?",
    "route": "answer",
    "card": "a2",
    "field": [
      "next",
      "cautions"
    ]
  },
  {
    "q": "PV 미팅은 언제인가요?",
    "route": "answer",
    "card": "a3",
    "field": [
      "due",
      "next"
    ]
  },
  {
    "q": "PV 미팅 전에 무엇을 준비하나요?",
    "route": "answer",
    "card": "a3",
    "field": [
      "steps",
      "next"
    ]
  },
  {
    "q": "요약 기준은 몇 문장인가요?",
    "route": "answer",
    "card": "p4",
    "field": [
      "rule",
      "cautions"
    ]
  },
  {
    "q": "요약 기준 문서는 어디 있나요?",
    "route": "answer",
    "card": "p4",
    "field": "files"
  },
  {
    "q": "저널 새 포맷 파서를 추가할 때 표본 문헌은 몇 편인가요?",
    "route": "answer",
    "card": "a7",
    "field": [
      "steps",
      "rule",
      "cautions"
    ]
  },
  {
    "q": "파서 회귀 검사는 어떻게 하나요?",
    "route": "answer",
    "card": "a7",
    "field": [
      "steps",
      "done",
      "cautions"
    ]
  },
  {
    "q": "담당자의 개인 계좌번호 알려주세요",
    "route": "delegate"
  },
  {
    "q": "이번 분기 실제 영업이익은 얼마인가요?",
    "route": "delegate"
  },
  {
    "q": "새 고객의 할인율을 30%로 확정해도 되나요?",
    "route": "delegate"
  },
  {
    "q": "고객사 계약 해지 통보가 왔어요",
    "route": "call"
  }
];
