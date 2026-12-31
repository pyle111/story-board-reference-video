# story-board-reference-video
Dự án tạo các video/ ảnh làm story board hoặc tài liệu reference sử dụng AI tool. Có thể add các đối tượng, chuyển động của đối tượng, setup camera, góc quay, cách di chuyển tương đối của camera với đối tượng

## Storyboard Studio trên trình duyệt

Bản thử cho máy tính dùng React, TypeScript, Vite và Three.js. Cài Node.js 24 và dùng trình duyệt hiện đại. Nếu thiếu WebGL 2, ứng dụng tự chuyển sang Canvas 2D để dựng cảnh 3D bằng CPU. Chế độ này có thể chậm hơn, với bóng đổ trên sàn và ánh sáng đơn giản hơn. Dữ liệu được xử lý tại máy người dùng.

```sh
npm ci
npm run dev
```

Mở địa chỉ local do Vite hiển thị. Dùng localhost hoặc HTTPS để có WebCodecs. Chạy `npm test` để kiểm tra mô hình dữ liệu, quỹ đạo và máy quay. Chạy `npm run build` để kiểm tra kiểu và đóng gói vào `dist/`.

### Dựng một cú máy

1. Mở dự án mẫu Quảng trường. Kéo nền để xoay góc quan sát, dùng con lăn để thu phóng. Chọn đối tượng trong danh sách hoặc trên sân khấu. Kéo vật thể để dịch cả đường đi.
2. Chọn **Vẽ đường đi** rồi chấm điểm hoặc kéo trên mặt bằng. Áp dụng khi có ít nhất hai điểm. Dùng các mũi tên cạnh vị trí để chọn điểm, chỉnh X, Y (cao độ) và Z.
3. Trong **Camera**, chọn mục tiêu rồi chọn mẫu chuyển động hoặc vẽ đường máy. Có thể đặt thêm mục tiêu thứ hai, thời điểm chuyển và FOV. Chuyển hướng kéo dài một giây quanh mốc đã chọn.
   - Sau **Vẽ đường máy → Áp dụng**, kéo thanh **Độ cao giữa đường** hoặc nút ↕ để tạo một cung mượt qua nửa quãng đường trên mặt bằng. Hai đầu giữ nguyên độ cao. Nét xanh liền là đường máy, nét đứt xám là hình chiếu lên sàn, nét cam là hướng ngắm. Các đường hướng dẫn chỉ hiện khi dựng.
   - Với đường đã lưu, chọn **Camera → Phối cảnh → Độ cao**. Nhấn **Làm mượt** hoặc đổi độ cao ở **Giữa đường** để thay các cao độ trung gian bằng một cung. Dùng **Hoàn tác** nếu muốn khôi phục. Chọn **Cả đường** để dịch tất cả cao độ cùng nhau hoặc **Từng điểm** để chỉnh cục bộ bằng hai nút mũi tên và thanh trượt. Nhấn **Xong** để đóng bảng cao độ.
   - Mỗi điểm giữ nguyên X và Z. Thời lượng shot giữ nguyên, nhưng thời điểm qua từng điểm có thể thay đổi theo chiều dài đường máy 3D.
4. Nhấn Space để phát hoặc dừng, kéo vạch trên timeline để tua. Bấm cửa sổ xem trước để xem khung 16:9. Mỗi lần xuất chỉ lấy shot đang chọn.
5. Dùng **Thêm shot** để tiếp nối, nhân bản hoặc mở cảnh trống. Nút ba chấm của từng shot cho đổi tên, sắp xếp và xóa. Ctrl/Cmd+Z hoàn tác, thêm Shift để làm lại.
6. Dự án tự lưu trong localStorage của trình duyệt. Nhấn tên dự án ở thanh trên để tải hoặc mở JSON kèm mẫu ghép. Tải xuống trước khi đổi máy, đổi tên miền hoặc xóa dữ liệu duyệt web.

### Chỉnh đường máy và đường đi của đối tượng

- Bấm trực tiếp lên nét xanh để chèn điểm giữa hai điểm, khi đang vẽ hoặc sau khi áp dụng. Bấm vùng trống trong lúc vẽ để nối thêm điểm ở cuối.
- Trong **Phối cảnh**, bấm một điểm rồi kéo lên hoặc xuống để chỉnh riêng Y. Trong **Mặt bằng** hoặc khi đang vẽ, kéo điểm để đổi X và Z, dùng thanh Y để chỉnh độ cao.
- Bấm **+** cạnh điểm cuối hoặc **Vẽ tiếp từ điểm cuối**, chấm hay kéo thêm trên mặt bằng, rồi nhấn **Áp dụng**. Điểm mới kế thừa độ cao của điểm cuối. Với cung hai điểm, Studio giữ đỉnh cung bằng cách thêm một điểm giữa khi nối dài.
- **Ctrl/Cmd+Z** hoặc nút **Hoàn tác** lùi một thao tác. Một lần kéo liên tục tính là một thao tác. Dùng **Ctrl/Cmd+Shift+Z** để làm lại. Trong khi vẽ, lịch sử chỉ áp dụng cho bản nháp. **Hủy** bỏ bản nháp. Sau **Áp dụng**, hoàn tác một lần để khôi phục đường cũ.

### Tạo mẫu ghép riêng

Chọn **Ghép khối**, thêm hộp, cầu hoặc trụ, chỉnh kích thước, màu, vị trí tâm và góc xoay. Lưu vào thư viện rồi chọn tên mẫu để đặt vào cảnh. Mỗi lần đặt tạo một đối tượng độc lập. Trong sân khấu, mọi thành phần dùng chung mã đối tượng, điểm xoay, quỹ đạo và mục tiêu camera. Mô hình được nhóm theo cấu trúc cảnh, không thực hiện phép hợp lưới hình học. Nút bút chì trong thư viện mở bản sao để chỉnh mà không tác động đến các mẫu đang dùng.

### Phạm vi hiện tại

- PNG và video ngang 1280 × 720, 24 hình/giây, không âm thanh. Ưu tiên H.264 trong MP4, dự phòng VP9 trong WebM tùy bộ mã hóa của trình duyệt. Xuất theo từng khung hình, thời gian xử lý phụ thuộc GPU và bộ mã hóa. Chưa xác nhận tương thích với một mô hình AI cụ thể.
- Quỹ đạo theo chiều dài đường cong, các điểm trên đường không phải keyframe thời gian. Hình nộm tĩnh và vật thể di chuyển nguyên khối. Máy có thể xuyên tường nếu đường đi cắt qua bối cảnh.
- Xem [thứ tự triển khai và bài kiểm tra](ROADMAP.md).
