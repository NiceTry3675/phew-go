// 모델로 잰 답변 평가를 저장해 둔 값. 근거와 측정 화면에서 '모델로 다시 재기'를 누르면 이 브라우저에서 새로 잰 값이 이 값 대신 보인다.
// 인터넷이 없는 곳에서도 마지막으로 잰 값을 보여 주려고 둔다. 값은 화면에서 실제로 잰 것만 옮겨 적는다.
// 평가셋의 건수가 달라지면 이 값은 화면에 나오지 않는다 (다시 재서 옮겨 적어야 한다).
export const savedModelEval = {
  model: 'gpt-6.2-astra', at: '11월 28일 15:48',
  dev: { n: 40, accuracy: 95, coverage: 91, wrongAuto: 1 },
  held: { n: 22, accuracy: 86, coverage: 77, wrongAuto: 1 },
  failed: 0,
};
