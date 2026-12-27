# Talk: Passkey cũ trong autofill: `signalUnknownCredential()` có giúp không?

**Video:** https://youtu.be/cJ_yl8aYpCI (YouTube, unlisted; ai có link cũng xem được)

**Thời lượng:** 7 phút 48 (giới hạn 8 phút). Slides: [slides.pdf](slides.pdf).

| Mốc | Người nói | Nội dung |
|---|---|---|
| 0:00 | Nguyễn Phú Dinh (23120031) | Câu hỏi, bài toán passkey cũ, trình duyệt nào hỗ trợ Signal API (slide 1, 2) |
| 1:52 | Nguyễn Ngọc Thiên Ân (23120018) | Baseline và change, setup, chạy `npm run measure`, log của lần chạy chính thức (slide 3 tới 5) |
| 4:08 | Hồ Hữu Hoàng Hải (23120040) | Kết quả kèm spread, so với ba cách khác, probe danh sách thiếu, khuyến nghị, cost, khi nào không dùng (slide 6 tới 9) |

Mọi số trong talk lấy từ `results/2026-12-24T07-11-26-680Z/summary.json`. Lần chạy chiếu trong video (`HEADED=1 RUNS=1 USERS=1 ONLY=main`) chỉ để minh hoạ, không phải số đã báo cáo; raw log của nó ở `results/talk-demo/2026-12-26T17-18-09-010Z/` (`dirtyWorkingTree: true` vì clone đó còn các thư mục kết quả chưa commit).
