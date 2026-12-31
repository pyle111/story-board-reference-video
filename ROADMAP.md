# Lộ trình Storyboard Studio

## 1. Dựng một cảnh, xem qua máy và xuất thử

Đã có trong bản thử. Ưu tiên chứng minh rằng người dựng có thể diễn tả được đường đi và góc máy trong clip. Cảnh dùng cùng đồng hồ để tua, xem trước và xuất file. Màn hình ghép khối tạo ra một mẫu có thể dùng cho nhiều shot. Có lưu JSON, nhân bản, tiếp nối và đổi thứ tự shot.

**Kiểm tra thủ công NT-05.** Tạo hộp, cầu và trụ, lưu lại. Trước khi chọn mẫu, số vật trong cảnh không đổi. Thêm mẫu, nhấp vào từng phần và thử kéo, xoay, đổi tỉ lệ. Toàn bộ mẫu phải chuyển động cùng nhau. Chọn mẫu làm mục tiêu camera, tải JSON rồi mở lại. Kiểm tra danh sách và timeline chỉ tăng một hàng.

## 2. Chốt nhịp và bố cục cho cú máy liên tục

Đây là phần cần làm tiếp vì đường cong và FOV cố định chưa mô tả được các đoạn dừng hoặc đổi góc phức tạp. Thêm mốc thời gian có thể kéo, dừng, tăng giảm tốc và lưu Camera Pose gồm vị trí, hướng, FOV, mục tiêu. Giữ các mốc đã ghim khi chỉnh điểm khác.

**Kiểm tra.** Dựng cảnh 10 giây. Người đi qua sân, máy từ 1,6 m lên 4,5 m đúng giây 5 rồi hạ về 1,6 m. Chuyển hướng từ người sang xe trong giây 4–6. Đổi mục tiêu vẫn giữ nguyên đường máy. So sánh ảnh ở cùng thời điểm giữa tua, phát và xuất. Thử cảnh quay qua cửa và đường tự giao.

## 3. Tài sản ngoài và lưu dự án

GLB từ Blender kéo theo yêu cầu đóng gói tài sản và quản lý bộ nhớ. Thêm xem trước GLB tĩnh, chỉnh hướng, đơn vị, điểm đặt, thay mẫu bằng mô hình mới và giữ mã đối tượng. Chuyển tài sản lớn sang IndexedDB, gói dữ liệu và tệp đính kèm khi tải xuống.

**Kiểm tra.** Thay khối hộp đã có đường đi bằng xe GLB. Mở dự án trên máy khác và kiểm tra hình học, kích thước, đường đi và mục tiêu máy.

## 4. Hoàn thiện đầu ra và hiệu năng

Thử sớm clip hiện có với công cụ AI được chọn. Từ yêu cầu thực tế, ưu tiên tỉ lệ dọc, vuông, tùy chọn độ phân giải và codec. Bổ sung phát liên tục và xuất nhiều shot khi định dạng từng shot đã ổn định. Đo thời gian tải, bộ nhớ, tốc độ xem trước với 3 chủ thể và 20 đạo cụ trên máy thật. Mục tiêu 30 FPS cần được đo trước khi công bố.

## 5. Mở rộng sau thử nghiệm

Đánh giá khả năng nhận biết dáng đi, chạy, trượt rồi quyết định thư viện hoạt ảnh. Xem xét điều khiển trực tiếp trong lúc ghi, ảnh tách nền và gợi ý mẫu từ mô tả. Tạo 3D bằng AI cần kiểm chứng chi phí, quyền gửi tài sản và chất lượng hình ở các góc khuất.
