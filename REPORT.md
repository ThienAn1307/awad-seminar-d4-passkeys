Repo: https://github.com/ThienAn1307/awad-seminar-d4-passkeys

# Passkey cũ trong autofill: `signalUnknownCredential()` có giúp không?

CSC13114 SEMINAR, topic D4. Nhóm 23120018 Nguyễn Ngọc Thiên Ân, 23120031 Nguyễn Phú Dinh, 23120040 Hồ Hữu Hoàng Hải. Mọi số ở đây chép từ `summary.json` và `timing.json` trong `results/2026-12-24T07-11-26-680Z/`, lần chạy chính thức trên commit `b02fa47`. Phương pháp ghi trước khi viết code: [docs/method.md](docs/method.md).

## 1. Bài toán và câu hỏi

Một passkey nằm ở hai nơi: public key trên server, private key trong password manager. Khi user gỡ passkey ở trang tài khoản, chỉ bản trên server mất. Lần đăng nhập sau, passkey đã gỡ "will still appear as a sign in option" [S13]; user chọn nó, xác thực xong rồi bị từ chối. User cũng không ngờ mình phải tự xoá bản còn lại: trong nghiên cứu của FIDO, "most participants did not anticipate having to remove their deleted passkey" [S14] (trang không nêu cỡ mẫu). Nhóm không tìm thấy số liệu về tỷ lệ user gặp lỗi.

> When the server has deleted a passkey that the browser's password manager still offers in autofill, does calling `PublicKeyCredential.signalUnknownCredential()` after the first failed passkey sign-in raise the first-try sign-in success rate (% of later sign-ins) and cut sign-in steps (actions per sign-in), without lowering sign-in success for users whose passkeys are still valid?

**Trả lời:** có, trong lab. Ở user có passkey cũ, từ lần đăng nhập thứ hai, thành công ở lần thử đầu tăng **từ 0% lên 100%** và số thao tác giảm **từ 5 xuống 3 mỗi lần đăng nhập** (median của 5 run, 5/5 giống hệt); user có passkey hợp lệ giữ nguyên số. Nếu user còn mật khẩu, `signalAllAcceptedCredentials()` cho cùng kết quả (mục 4).

## 2. Setup

| | Giá trị (từ `env.json`) |
|---|---|
| Máy, phần mềm | Laptop i5-8300H, Windows 11 (`10.0.26300 x64`); Node `v24.11.1`, Playwright `1.65.1`, Chrome for Testing `159.0.8154.6` (new headless); Express, `@simplewebauthn/server` 14.1.0 và `/browser` 14.0.0, rpId `localhost` [S12] |
| Authenticator | Virtual authenticator của CDP (`ctap2`, `internal`, resident key, UV); mỗi user một authenticator giữ đúng một passkey |
| Phép đo chính | 3 nhóm × 10 user × 5 phiên. `stale`: máy còn passkey, server đã xoá. `valid` (đối chứng): còn ở cả hai phía. `nopasskey`: chỉ có mật khẩu |
| Phép so 4 cách | 3 nhóm trên và `stale-nopw` (tài khoản chỉ có passkey, server đã xoá) × 5 user × 3 phiên |
| Run | 5 run mỗi arm; hai arm chính theo thứ tự ABBA ABBA AB, các arm khác xoay vòng; mỗi run dùng app và trình duyệt mới |

**Đếm thao tác.** Autofill không hiện UI dưới automation, nên thao tác tính theo mô hình khai báo trước (method.md mục 5, 13): chọn và xác thực passkey là 2, mật khẩu là 3 (username, mật khẩu, submit). Giả định user luôn chọn passkey được đề xuất, mỗi phiên một lần. **Headline** là nhóm `stale`, phiên 2 tới 5; phiên 1 giống nhau ở hai arm vì signal chỉ được gọi sau lần thất bại đầu.

## 3. Baseline và change

Cùng một app, chỉ khác cờ `SIGNAL`. Phần code khác nhau là 3 dòng trong `app/public/signin.js`:

```js
if (window.labConfig.signal) {
  try { await PublicKeyCredential.signalUnknownCredential({ rpId: 'localhost', credentialId: response.id }); lab.signalled.push('unknownCredential'); } catch (err) { lab.signalError = err.name; }
}
```

Test `AC9` kiểm rằng HTML trang `/signin` ở hai arm chỉ khác đúng dòng `window.labConfig`. **Giữ cố định** (phần lớn ghi trong `env.json`): bản trình duyệt và Playwright, options của authenticator, code app trừ cờ `SIGNAL`, danh sách user và mật khẩu, mô hình bước, timeout 5 s, rpId và máy đo.

## 4. Kết quả

**Phép đo chính.** Mỗi ô ghi % thành công ở lần thử đầu / thao tác mỗi lần đăng nhập. Median của 5 run, min bằng max ở mọi ô (5/5 giống hệt).

| Nhóm | Phiên 1, cả hai arm | Phiên 2 tới 5, baseline | Phiên 2 tới 5, change |
|---|---|---|---|
| `stale` | 0 / 5 | 0 / 5 | **100 / 3** |
| `valid` | 100 / 2 | 100 / 2 | 100 / 2 |
| `nopasskey` | 100 / 3 | 100 / 3 | 100 / 3 |

Baseline mời passkey cũ ở mọi phiên: chọn nó (2), bị từ chối, rồi gõ mật khẩu (3). Ở change, signal ở phiên 1 xoá passkey đó, nên từ phiên 2 autofill không mời gì. Mọi user cuối cùng đều vào được ở cả hai arm.

**So với các cách khác.** Cùng app, cùng cách ghi; 5/5 run giống hệt.

| Cách xử lý | `stale`, phiên 1 | `stale`, phiên 2–3 | `valid` | `stale-nopw`, phiên 2–3: bị mời passkey cũ |
|---|---|---|---|---|
| Không làm gì | 0 / 5 | 0 / 5 | 100 / 2 | 100% |
| `signalUnknownCredential` khi bị từ chối | 0 / 5 | 100 / 3 | 100 / 2 | **0%** |
| `signalAllAcceptedCredentials` sau đăng nhập | 0 / 5 | 100 / 3 | 100 / 2 | 100% |
| Hỏi username trước (`allowCredentials`) | **100 / 4** | 100 / 4 | 100 / **3** | 0% |

- **Hai signal cho cùng kết quả khi user còn mật khẩu.** `signalUnknownCredential` chỉ hơn khi user chưa đăng nhập được, vì signal kia cần một lần đăng nhập thành công.
- **Hỏi username trước** đúng ngay từ lần đầu, nhưng username và nút "Tiếp tục" là 2 thao tác, rồi mới tới passkey (thêm 1) hoặc mật khẩu (thêm 2). Vì vậy passkey tốt tăng từ 2 lên 3, chỉ có mật khẩu từ 3 lên 4. Con số 3 giả định trình duyệt không đòi thêm click xác nhận (method.md mục 13, A6).
- **Không cách nào cứu tài khoản chỉ có passkey:** `stale-nopw` bị lockout 100% ở cả bốn cách; cần luồng khôi phục.

**Probe: `signalAllAcceptedCredentials` với danh sách thiếu.** 10 user có hai passkey; server cố ý bỏ một ID khỏi danh sách. Passkey còn tốt bị xoá ở **100%** user. Người còn mật khẩu đi từ 2 lên 3 thao tác; tài khoản chỉ có passkey bị **lockout 100%**. Danh sách đúng: 0% bị xoá, 0% lockout.

**Kiểm chéo.** Cùng lệnh ra đúng các số % và thao tác trên ở CI ubuntu (`results/ci-ubuntu/2026-12-24T07-06-37-973Z/`, 50/50 lần chạy `ok`; commit `0f4e501` là bản merge thử của PR, code giống `b02fa47`). Phép đo chính và probe còn trùng với các lần đo 28/11 trên laptop này, WSL và máy Linux của Dinh.

## 5. Khuyến nghị

**Dùng cả hai signal, mỗi cái đúng chỗ:** `signalUnknownCredential()` khi server chắc chắn không còn passkey vừa nhận; `signalAllAcceptedCredentials()` với danh sách đầy đủ sau khi đăng nhập. Spec cũng chia theo việc user đã đăng nhập hay chưa [S1]. Trình duyệt không hỗ trợ thì nhắc user tự xoá trong password manager.

- **Cost.** Không thêm dependency. `signalUnknownCredential`: 3 dòng ở client, và server phải trả lỗi riêng cho credential không tồn tại. `signalAllAcceptedCredentials`: một hàm ngắn ở client, và server phải trả user ID cùng danh sách ID đầy đủ. Không tốn tiền dịch vụ. Độ phủ: Chrome desktop từ 132 [S3], Chrome Android từ 144 [S4], Safari 26 [S5]; Firefox chưa có [S6]; test `AC13` bỏ hàm này trong Chromium và user vẫn vào được bằng mật khẩu.
- **Thời gian máy** (ms, localhost; median, min–max của 5 run; cách gộp chốt sau khi có số). Phiên 1 của `stale`, lúc signal được gọi: phép đo chính không thấy khác, 272 (246,5–316) và 271,5 (254–289); ở phép so 4 cách, cả hai signal chậm hơn khoảng 30 ms, từ 277 (258–294) lên 310 (279–312) và 308 (291–336), nhưng trên CI chỉ từ 160 (155–170) lên 163 (159–164) và 170 (167–171) (`timing.json` của lần CI). Hỏi username trước: passkey tốt từ 97 (80,5–101) lên 185 (165,5–189) ở phiên 2–3.
- **Khi nào không nên dùng, hoặc phải cẩn thận.**
  - *Danh sách không chắc đầy đủ.* Probe ở trên cho thấy hậu quả; spec cảnh báo credential vắng mặt "will be removed or hidden, potentially irreversibly" [S2].
  - *User giữ nhiều tài khoản trên cùng máy Apple.* Trên iOS và macOS 26, cả hai signal có thể xoá luôn passkey của tài khoản khác cùng site nếu tài khoản đó có passkey và mật khẩu lưu qua hộp thoại hệ thống: hai bug WebKit còn mở [S15], một bug do Corbado gửi [S16]. Nhóm không đo Safari.
  - *Site phải chống dò tài khoản.* Spec khuyên làm cho lỗi sai chữ ký và lỗi không có credential "indistinguishable" [S17], còn signal này cần server nói rõ. Nhóm suy luận rủi ro thấp: kẻ dò phải biết credential ID.
  - *Server chưa chắc credential đã mất*, ví dụ database lỗi tạm thời: "signal methods do not indicate whether the operation succeeded" [S1], nên xoá nhầm thì trang không biết.

## 6. Giới hạn

- **Virtual authenticator không phải password manager.** Signal *xoá* credential khỏi virtual authenticator; Google Password Manager *ẩn* và khôi phục được [S4], Apple thì xoá [S7] và đưa vào mục "recently deleted" [S15]. Nhóm không có số đo nào trên password manager thật.
- **"User có passkey hợp lệ giữ nguyên số" chỉ cho thấy app không gọi nhầm.** Ở nhóm `valid`, signal không được gọi lần nào (0/250 phiên). Nhóm không đo hậu quả khi server báo nhầm một passkey còn tốt.
- **Thao tác là mô hình, không quan sát được.** User biết bỏ qua passkey cũ thì khoảng cách hẹp lại.
- **Một bản Chromium, user tổng hợp, mỗi máy một passkey.** Spread bằng 0 vì hệ đo xác định, không nói gì về biến thiên ngoài đời. Không đo trường hợp passkey cũ nằm lẫn với passkey tốt. Ba cách đầu của phép so đã được chạy thử trước khi ghi dự đoán (method.md mục 13).

**Không đo:** conditional create (mặc định trên Chrome desktop từ 136 [S9]) không tự động hoá được dưới CDP: tạo được 0/5 passkey, modal create đối chứng 5/5 (`results/conditional-create/2026-11-28T13-17-23-815Z/`). Digital Credentials API [S10]: nhóm không có ví hay credential thật.

## 7. Nguồn

Dinh đọc lại S1 tới S12 ngày 28/11/2026 (S8, S11 không còn dùng), S13 tới S17 và mục 5.1.10.3 ngày 26/12/2026. Ngày 27/12/2026 trợ lý AI dò lại mọi câu trích: chỉ S10 đổi ngày (`docs/sources.md`).

| # | Fact | Nguồn |
|---|---|---|
| S1, S2, S17 | WebAuthn Level 3 là W3C Recommendation (25/08/2026). S1: Signal API (section 5.1.10). S2: danh sách thiếu (5.1.10.3). S17: username enumeration (14.6.2) | [W3C TR webauthn-3](https://www.w3.org/TR/webauthn-3/#sctn-signal-methods) |
| S3, S4 | S3: Chrome desktop có Signal API "Enabled by default" từ 132 (stable 2025-01-14). S4: Chrome Android có từ 144; Google Password Manager ẩn passkey thay vì xoá, khôi phục được | [chromestatus](https://chromestatus.com/feature/5101778518147072), [Chromium Dash](https://chromiumdash.appspot.com/fetch_milestone_schedule?mstone=132); [Chrome blog](https://developer.chrome.com/blog/signal-api-android) |
| S5, S6, S7 | S5: Safari 26 "Added support for the WebAuthn Signal API". S6: Firefox chưa hiện thực (NEW). S7: Apple xoá passkey không có trong danh sách | [Safari 26](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes), [Bugzilla 2039672](https://bugzilla.mozilla.org/show_bug.cgi?id=2039672), [WWDC25 279](https://developer.apple.com/videos/play/wwdc2025/279/) |
| S9, S10 | S9: conditional create "Enabled by default" trên Chrome desktop từ 136. S10: Digital Credentials API là W3C Working Draft (04/12/2026) | [chromestatus](https://chromestatus.com/feature/5135710007590912), [W3C WD](https://www.w3.org/TR/2026/WD-digital-credentials-20261204/) |
| S12 | Playwright 1.65.1 đi kèm Chrome for Testing 159.0.8154.6 (khớp `env.json`); `@simplewebauthn/browser` 14.0.0, `@simplewebauthn/server` 14.1.0 | [browsers.json](https://raw.githubusercontent.com/microsoft/playwright/v1.65.1/packages/playwright-core/browsers.json), [npm browser](https://registry.npmjs.org/@simplewebauthn/browser), [npm server](https://registry.npmjs.org/@simplewebauthn/server) |
| S13, S14 | S13: passkey đã gỡ vẫn được đề xuất (2025-05-15). S14: nghiên cứu user của FIDO (2024-05-24) | [web.dev](https://web.dev/articles/passkey-management), [Passkey Central](https://www.passkeycentral.org/design-guidelines/optional-patterns/remove-passkeys-from-service-provider-account-settings) |
| S15, S16 | S15: signal xoá cả passkey của tài khoản khác trên iOS và macOS 26, hai bug còn NEW. S16: Corbado (bán dịch vụ passkey, bên gửi bug 322267) tái hiện trên iOS 26.0.1, 26.5, 26.6.1 | WebKit [322267](https://bugs.webkit.org/show_bug.cgi?id=322267), [302624](https://bugs.webkit.org/show_bug.cgi?id=302624); [Corbado](https://www.corbado.com/blog/signal-api-ios-passkey-deletion-bug) |
