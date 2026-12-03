-- 중복 접수 조사용 읽기 쿼리
SELECT partner_id, event_id, COUNT(*) AS receipt_count
FROM event_receipts
GROUP BY partner_id, event_id
HAVING COUNT(*) > 1;
