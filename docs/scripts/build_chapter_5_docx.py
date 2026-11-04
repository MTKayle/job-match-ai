import os
import sys
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn

sys.stdout.reconfigure(encoding='utf-8')

def set_cell_background(cell, hex_color):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_table_borders(table, color="90A4AE", sz="4", val="single"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>\n'
        f'  <w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:left w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:right w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:insideV w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)

def add_heading_1(doc, text):
    try:
        p = doc.add_paragraph(style='Heading 1')
    except Exception:
        p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(12)
    p.paragraph_format.line_spacing = 1.3
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(16)
    run.font.bold = True
    run.font.color.rgb = RGBColor(13, 71, 161)
    return p

def add_heading_2(doc, text):
    try:
        p = doc.add_paragraph(style='Heading 2')
    except Exception:
        p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.3
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(14)
    run.font.bold = True
    run.font.color.rgb = RGBColor(21, 101, 192)
    return p

def add_heading_3(doc, text):
    try:
        p = doc.add_paragraph(style='Heading 3')
    except Exception:
        p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.3
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(13)
    run.font.bold = True
    run.font.color.rgb = RGBColor(38, 50, 56)
    return p

def add_heading_4(doc, text):
    try:
        p = doc.add_paragraph(style='Heading 4')
    except Exception:
        p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.3
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(13)
    run.font.bold = True
    run.font.italic = True
    run.font.color.rgb = RGBColor(55, 71, 79)
    return p

def add_body_p(doc, text, bold_prefix=None, bullet=False):
    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.space_after = Pt(6)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if bullet:
        p.paragraph_format.left_indent = Inches(0.25)
        run_b = p.add_run("•  ")
        run_b.font.name = 'Times New Roman'
        run_b.font.size = Pt(13)
        run_b.font.bold = True
    if bold_prefix:
        r_pre = p.add_run(bold_prefix)
        r_pre.font.name = 'Times New Roman'
        r_pre.font.size = Pt(13)
        r_pre.font.bold = True
    r_txt = p.add_run(text)
    r_txt.font.name = 'Times New Roman'
    r_txt.font.size = Pt(13)
    return p

def add_table_caption(doc, tbl_num_str, tbl_title):
    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(10)
    p_cap.paragraph_format.space_after = Pt(4)
    
    r_tbl = p_cap.add_run(tbl_num_str + ": ")
    r_tbl.font.name = 'Times New Roman'
    r_tbl.font.size = Pt(11.5)
    r_tbl.font.bold = True
    
    r_title = p_cap.add_run(tbl_title)
    r_title.font.name = 'Times New Roman'
    r_title.font.size = Pt(11.5)
    r_title.font.italic = True

def format_custom_table(table, col_widths, headers, data, header_bg="E3F2FD"):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color="90A4AE", sz="4")
    
    # Header Row
    hdr_cells = table.rows[0].cells
    for i, h_text in enumerate(headers):
        hdr_cells[i].text = h_text
        set_cell_background(hdr_cells[i], header_bg)
        set_cell_margins(hdr_cells[i], top=120, bottom=120, left=150, right=150)
        p = hdr_cells[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        for r in p.runs:
            r.font.name = 'Times New Roman'
            r.font.size = Pt(11.5)
            r.font.bold = True
            r.font.color.rgb = RGBColor(13, 71, 161)
            
    # Data Rows
    for r_idx, row_data in enumerate(data):
        row_cells = table.rows[r_idx + 1].cells
        bg_col = "FAFAFA" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row_data):
            row_cells[c_idx].text = str(val)
            set_cell_background(row_cells[c_idx], bg_col)
            set_cell_margins(row_cells[c_idx], top=90, bottom=90, left=130, right=130)
            p = row_cells[c_idx].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.2
            if c_idx == 0 or len(str(val)) < 15:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.font.size = Pt(11)
                
    # Apply column widths
    for row in table.rows:
        for i, w in enumerate(col_widths):
            row.cells[i].width = Inches(w)

def build_chapter_5(doc):
    # Tiêu đề chương
    add_heading_1(doc, "CHƯƠNG 5: KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN\n(CONCLUSION AND FUTURE WORK)")
    
    # Đoạn mở đầu
    add_body_p(doc, "Đề tài \"JobMatch - Hệ thống kết nối việc làm và giả lập phỏng vấn thông minh\" được nghiên cứu và phát triển với sứ mệnh giải quyết triệt để sự bất cân xứng thông tin và khoảng cách kỹ năng trong thị trường tuyển dụng hiện đại. Thông qua việc tích hợp sâu rộng các thành tựu tiên tiến nhất của Trí tuệ Nhân tạo thế hệ mới (Generative AI & LLMs), kết hợp cùng kiến trúc vi dịch vụ phân tách hiệu năng cao, dự án đã hiện thực hóa một nền tảng toàn diện hỗ trợ đắc lực cho cả hai đối tượng: Ứng viên (Candidates) và Nhà tuyển dụng (Recruiters). Chương này sẽ tổng kết các kết quả kỹ thuật cốt lõi đã đạt được, phân tích khách quan các mặt hạn chế còn tồn tại, và vạch ra lộ trình chiến lược cùng các định hướng kỹ thuật chuyên sâu để phát triển dự án trong tương lai.")

    # 5.1 Tổng kết kết quả đạt được
    add_heading_2(doc, "5.1 Tổng kết kết quả đạt được (Project Summary & Achievements)")
    
    add_heading_3(doc, "5.1.1 Đánh giá mức độ hoàn thành so với mục tiêu ban đầu")
    add_body_p(doc, "Đối chiếu với các yêu cầu chức năng (FR-M01 đến FR-M08) và các mục tiêu phi chức năng khắt khe đã đề ra từ giai đoạn khởi tạo dự án, nhóm tác giả đã hoàn thành 100% các phân hệ nghiệp vụ cốt lõi, đảm bảo hệ thống vận hành ổn định, chính xác và có khả năng chịu tải tốt:")

    # Bảng 5.1
    add_table_caption(doc, "Bảng 5.1", "Đánh giá kết quả hiện thực hóa các phân hệ chức năng cốt lõi")
    tbl_fr = doc.add_table(rows=9, cols=4)
    headers_fr = ["Mã yêu cầu", "Tên phân hệ chức năng", "Mức độ hoàn thành", "Kết quả kỹ thuật đạt được"]
    data_fr = [
        ["FR-M01", "Quản trị Định danh & Phân quyền (Auth & RBAC)", "100% Hoàn thành", "Xác thực không trạng thái JWT, phân quyền 3 vai trò (CANDIDATE, RECRUITER, ADMIN), cơ chế Refresh Token Rotation an toàn tuyệt đối."],
        ["FR-M02", "Quản lý Hồ sơ & CV Đa phiên bản", "100% Hoàn thành", "Bóc tách PDF tự động bằng PDFBox/PyMuPDF, quản lý nhiều bản CV, tính toán mã băm SHA-256 chống trùng lặp dữ liệu."],
        ["FR-M03", "Quản trị Tin tuyển dụng (Job Lifecycle)", "100% Hoàn thành", "Hỗ trợ soạn thảo Rich Text, quản lý trạng thái tin, phiên bản hóa JD (jd_version) kích hoạt re-embedding tự động."],
        ["FR-M04", "So khớp Thông minh Đa tầng (Two-Tier Matching)", "100% Hoàn thành", "Fast Match kết hợp Cosine HNSW + Jaccard (< 15ms); Deep Match phân tích chuyên sâu qua Gemini LLM."],
        ["FR-M05", "Gợi ý Việc làm Cá nhân hóa", "100% Hoàn thành", "Tìm kiếm độ tương đồng vector ngữ nghĩa đa chiều, tự động gợi ý danh sách việc làm phù hợp nhất cho từng hồ sơ ứng viên."],
        ["FR-M06", "Quản lý Đơn ứng tuyển & Khóa trạng thái", "100% Hoàn thành", "Máy trạng thái (State Machine) quản lý vòng đời đơn; cơ chế khóa chỉnh sửa dữ liệu khi vào giai đoạn xét duyệt."],
        ["FR-M07", "Giả lập Phỏng vấn Tương tác Thích ứng (AI Mock)", "100% Hoàn thành", "Quản lý phiên hội thoại đa lượt, sinh câu hỏi phỏng vấn theo ngữ cảnh thực, chấm điểm và đề xuất cải thiện chuyên sâu."],
        ["FR-M08", "Quản trị Hệ thống & Bus Sự kiện Bất đồng bộ", "100% Hoàn thành", "Apache Kafka làm trung tâm phân tán sự kiện, xử lý bất đồng bộ các tác vụ AI nặng, bảo đảm Idempotency tuyệt đối."]
    ]
    format_custom_table(tbl_fr, [1.0, 1.8, 1.3, 2.7], headers_fr, data_fr, "E3F2FD")

    add_heading_3(doc, "5.1.2 Những đóng góp chính về mặt kỹ thuật và công nghệ")
    add_body_p(doc, "Dự án đã ghi nhận nhiều giải pháp công nghệ nổi bật mang tính thực tiễn cao, đóng góp giá trị kỹ thuật rõ rệt vào việc xây dựng các hệ thống AI ứng dụng quy mô lớn:")
    
    add_body_p(doc, "Xây dựng kiến trúc phân tách rõ ràng giữa Java Spring Boot và Python FastAPI. Java Core đảm nhận vai trò quản trị giao dịch ACID, phân quyền bảo mật và lưu trữ quan hệ vững chắc; trong khi Python AI Service được tối ưu chuyên biệt cho tính toán vector, học máy và điều phối tương tác với mô hình ngôn ngữ lớn (LLM).", bold_prefix="1. Kiến trúc phân tách dịch vụ đa ngôn ngữ (Decoupled Polyglot Architecture): ", bullet=True)
    
    add_body_p(doc, "Giải quyết triệt để bài toán kinh tế và độ trễ khi ứng dụng Trí tuệ Nhân tạo. Tầng 1 (Fast Match) sử dụng chỉ mục vector HNSW trên pgvector và phép so khớp tập hợp Jaccard giúp trả về kết quả trong dưới 15ms với chi phí 0 USD API. Tầng 2 (Deep Match) chỉ kích hoạt theo nhu cầu với thuật toán Cắt giảm Token (Token Pruning Engine) kết hợp bộ nhớ đệm vĩnh viễn (Content Caching), giúp tiết kiệm tới 70% lượng token và giảm thời gian phản hồi từ 12s xuống còn 3 - 4s.", bold_prefix="2. Giải pháp So khớp Đa tầng Hai cấp độ (Two-Tier Hybrid Matching Engine): ", bullet=True)

    add_body_p(doc, "Không dừng lại ở việc hỏi - đáp máy móc, hệ thống áp dụng kỹ thuật điều khiển chỉ thị nâng cao (Advanced Prompt Engineering) và cơ chế lưu trữ máy trạng thái hội thoại. AI tự động bám sát bản mô tả công việc (JD) và CV cụ thể để đặt các câu hỏi đào sâu (follow-up questions), phân tích điểm mạnh, điểm yếu và xuất báo cáo phản hồi toàn diện sau phỏng vấn.", bold_prefix="3. Nền tảng Giả lập Phỏng vấn Thích ứng Động (Dynamic Adaptive Mock Interview): ", bullet=True)

    add_body_p(doc, "Sử dụng Apache Kafka làm bộ đệm giảm áp lực (Shock Absorber), ngăn chặn hiện tượng nghẽn luồng và sập máy chủ khi lượng tải hồ sơ tăng đột biến trong giờ cao điểm. Toàn bộ tác vụ bóc tách văn bản, tính toán vector embedding và phân tích AI đều được thực thi bất đồng bộ với cơ chế bảo đảm tính bất biến (Idempotent Event Handlers).", bold_prefix="4. Thiết kế Chịu tải cao và Chống chịu lỗi vững chắc (High Availability & Fault Tolerance): ", bullet=True)

    # 5.2 Các mặt hạn chế và thách thức kỹ thuật còn tồn tại
    add_heading_2(doc, "5.2 Các mặt hạn chế và thách thức kỹ thuật còn tồn tại (Limitations & Technical Challenges)")
    add_body_p(doc, "Mặc dù đã đạt được những kết quả rất tích cực, trong quá trình phát triển và kiểm thử thực nghiệm, nhóm tác giả cũng thẳng thắn nhìn nhận các hạn chế và thách thức kỹ thuật cần được khắc phục:")

    add_body_p(doc, "Mặc dù chi phí đã được tối ưu nhờ Token Pruning và Caching, việc vận hành tầng Deep Match và Mock Interview vẫn phụ thuộc vào API thương mại của Google Cloud. Trong trường hợp hệ thống mở rộng lên hàng triệu người dùng, chi phí tích lũy hàng tháng sẽ là rào cản tài chính đáng kể. Ngoài ra, sự phụ thuộc vào hạ tầng mạng đám mây bên thứ ba có thể tiềm ẩn rủi ro khi dịch vụ nhà cung cấp gặp sự cố hoặc áp đặt chính sách giới hạn tần suất (Rate Limiting).", bold_prefix="1. Phụ thuộc vào dịch vụ LLM đám mây bên thứ ba (Third-party Cloud Dependency): ", bullet=True)

    add_body_p(doc, "Module trích xuất hiện tại hoạt động hiệu quả cao với các tệp PDF chứa văn bản ký tự số (Digital Text). Tuy nhiên, đối với các bản CV dạng ảnh quét (Scanned PDF) hoặc các bản thiết kế đồ họa phức tạp (nhiều cột, biểu đồ, icon kỹ năng phi chuẩn tạo từ Photoshop/Canva), thư viện bóc tách văn bản truyền thống đôi khi gặp hiện tượng nhảy dòng, đảo lộn thứ tự ngữ cảnh hoặc thất thoát thông tin dạng khối.", bold_prefix="2. Giới hạn trong xử lý tệp CV dạng hình ảnh và bố cục phi chuẩn (Complex Document Layouts): ", bullet=True)

    add_body_p(doc, "Phiên phỏng vấn hiện tại được hiện thực hóa thông qua giao diện Web Chat bằng văn bản. Dù chất lượng nội dung câu hỏi rất sâu sắc, phương thức này chưa tái hiện trọn vẹn áp lực tâm lý của một buổi phỏng vấn thực tế vốn đòi hỏi khả năng phản xạ giao tiếp bằng giọng nói (Voice Communication), ngữ điệu tự tin và ngôn ngữ hình thể (Body Language).", bold_prefix="3. Trải nghiệm phỏng vấn giả lập chưa bao quát đa phương thức (Lack of Multimodal Interaction): ", bullet=True)

    add_body_p(doc, "Các kịch bản đánh giá và dữ liệu kiểm thử hiện tại tập trung chủ yếu vào nhóm ngành Kỹ thuật Phần mềm và Công nghệ Thông tin (IT) với quy mô phòng thí nghiệm. Hệ thống cần được tiếp tục kiểm chứng và đo lường độ chính xác trên các nhóm ngành nghề phi kỹ thuật (Marketing, Tài chính, Bán hàng) cũng như trong môi trường doanh nghiệp thực tế quy mô lớn.", bold_prefix="4. Tính đại diện của tập dữ liệu kiểm thử thực nghiệm: ", bullet=True)

    # 5.3 Các định hướng phát triển tiếp theo của dự án
    add_heading_2(doc, "5.3 Các định hướng phát triển tiếp theo của dự án (Future Work & Strategic Roadmap)")
    add_body_p(doc, "Nhằm khắc phục triệt để các hạn chế nêu trên, đồng thời từng bước nâng cấp JobMatch AI trở thành một giải pháp phần mềm cấp doanh nghiệp (Enterprise-Grade Platform) sẵn sàng thương mại hóa, nhóm tác giả đề xuất 5 nhóm định hướng phát triển chiến lược và kế hoạch hiện thực hóa chi tiết như sau:")

    # 5.3.1
    add_heading_3(doc, "5.3.1 Nâng cấp Mô hình Trí tuệ Nhân tạo và Xử lý Tài liệu Đa phương thức (AI & Multimodal Document Processing)")
    add_body_p(doc, "Trí tuệ nhân tạo là linh hồn của hệ thống JobMatch AI. Các bước nâng cấp tiếp theo sẽ tập trung vào việc tự chủ hóa công nghệ mô hình và nâng cao độ chính xác trong hiểu văn bản tuyển dụng:")
    
    add_body_p(doc, "Hiện nay hệ thống sử dụng mô hình embedding tổng quát. Định hướng tiếp theo là xây dựng tập dữ liệu huấn luyện gồm hơn 100.000 cặp CV - JD song ngữ Anh - Việt, tiến hành tinh chỉnh (Fine-tuning) mô hình Sentence-Transformers dựa trên kỹ thuật Multiple Negatives Ranking Loss. Điều này giúp mô hình thấu hiểu sâu sắc các thuật ngữ công nghệ viết tắt, sự tương đương giữa các framework (ví dụ: nhận biết mối liên hệ ngầm giữa React và Vue, hoặc Kubernetes và Docker Swarm) mà các mô hình đa dụng thông thường dễ bỏ sót.", bold_prefix="• Tự huấn luyện và Tinh chỉnh Mô hình Nhúng chuyên biệt (Domain-Specific Embedding Fine-Tuning): ")
    
    add_body_p(doc, "Tích hợp mô hình thị giác tài liệu LayoutLMv3 hoặc Donut kết hợp OCR công nghệ cao (Tesseract / PaddleOCR). Phương pháp này xử lý CV như một bức ảnh đa chiều có tọa độ không gian, phân tách chính xác các bảng thông tin, cột kỹ năng và thanh tiến độ đồ họa, triệt tiêu hoàn toàn lỗi đảo lộn thứ tự khối văn bản.", bold_prefix="• Bóc tách Tài liệu CV Đa phương thức bằng Thị giác Máy tính (Multimodal Document Parsing): ")

    add_body_p(doc, "Nhằm cắt giảm phụ thuộc vào API thương mại và bảo vệ tuyệt đối tính riêng tư của dữ liệu ứng viên doanh nghiệp, dự án định hướng triển khai các mô hình ngôn ngữ nhỏ mã nguồn mở (như LLaMA-3-8B-Instruct, Mistral-7B, Qwen-2.5) được lượng tử hóa 4-bit (AWQ / GPTQ) chạy trực tiếp trên máy chủ cục bộ thông qua vLLM hoặc Ollama. Giải pháp này giúp triệt tiêu hoàn toàn chi phí biến đổi cho các tác vụ phân tích cơ bản, bảo đảm dữ liệu hồ sơ không bao giờ rời khỏi hạ tầng nội bộ.", bold_prefix="• Tự chủ Hạ tầng AI với Mô hình Ngôn ngữ Nhỏ Cục bộ (On-Premise Small Language Models - SLM): ")

    # 5.3.2
    add_heading_3(doc, "5.3.2 Phát triển Giả lập Phỏng vấn Đa phương thức Thời gian thực (Real-Time Multimodal Mock Interview)")
    add_body_p(doc, "Nâng cấp phân hệ Mock Interview từ một chatbot văn bản trở thành một chuyên gia phỏng vấn ảo chân thực và sinh động:")

    add_body_p(doc, "Ứng dụng giao thức truyền thông thời gian thực WebRTC kết hợp chuỗi công nghệ Speech-to-Text (OpenAI Whisper) và Text-to-Speech siêu mượt (ElevenLabs / Kokoro TTS), hoặc tích hợp Gemini Multimodal Live API. Hệ thống cho phép ứng viên và AI trò chuyện trực tiếp qua giọng nói với độ trễ cực thấp (< 500ms), hỗ trợ cơ chế ngắt lời tự nhiên (Natural Barge-in) hệt như một buổi phỏng vấn thực tế qua Google Meet hay Zoom.", bold_prefix="• Đàm thoại Giọng nói Hai chiều Thời gian thực (Full-Duplex Speech-to-Speech via WebRTC): ")

    add_body_p(doc, "Sử dụng camera của người dùng kết hợp các mô hình thị giác máy tính nhẹ (MediaPipe / OpenCV) để phân tích hành vi phi ngôn ngữ trong quá trình phỏng vấn: tần suất duy trì giao tiếp bằng mắt (Eye Contact Tracking), tư thế ngồi, mức độ biến thiên cảm xúc trên khuôn mặt (Facial Emotion Recognition) và tốc độ phát âm. Báo cáo sau phỏng vấn sẽ cung cấp thêm chỉ số tự tin và lời khuyên điều chỉnh phong thái ứng xử chuyên nghiệp.", bold_prefix="• Phân tích Thị giác và Biểu cảm Phi ngôn ngữ (Computer Vision Behavioral Analysis): ")

    add_body_p(doc, "Đối với các vị trí Lập trình viên, phân hệ phỏng vấn sẽ tích hợp trực tiếp một trình soạn thảo mã nguồn trực quan (Monaco Editor - nền tảng của VS Code) kết hợp với môi trường thực thi hộp cát an toàn (Docker Isolation Sandbox / WebAssembly). AI phỏng vấn viên có thể giao các bài toán thuật toán trực tiếp, quan sát luồng tư duy giải thuật của ứng viên, phân tích độ phức tạp thời gian/không gian (Big-O) và gợi ý tối ưu hóa mã nguồn theo chuẩn công nghiệp.", bold_prefix="• Tích hợp Môi trường Thao tác Mã nguồn Trực tiếp (In-browser Interactive Coding Sandbox): ")

    # 5.3.3
    add_heading_3(doc, "5.3.3 Cơ chế Tự học và Đồ thị Tri thức Nghề nghiệp (Continuous Learning & Job Knowledge Graph)")
    add_body_p(doc, "Chuyển dịch hệ thống từ cơ chế so khớp tĩnh sang một cỗ máy tự thích nghi và thấu hiểu mối tương quan nghề nghiệp đa chiều:")

    add_body_p(doc, "Thiết lập đường ống thu thập dữ liệu phản hồi ngầm định và tường minh (Implicit & Explicit Feedback): tỷ lệ ứng viên bấm xem tin, số lượng hồ sơ được Nhà tuyển dụng quyết định mời phỏng vấn, hồ sơ bị từ chối sau vòng duyệt. Dữ liệu này được đưa vào mô hình học tăng cường để tự động tinh chỉnh động bộ trọng số alpha (Cosine Similarity), beta (Jaccard Index) và gamma (Kinh nghiệm) theo từng ngành nghề cụ thể.", bold_prefix="• Vòng lặp Học Tăng cường từ Phản hồi Người dùng (RLHF & Continuous Active Feedback Loop): ")

    add_body_p(doc, "Triển khai cơ sở dữ liệu đồ thị Neo4j để xây dựng một bản đồ tri thức nghề nghiệp hoàn chỉnh. Đồ thị thể hiện mối liên hệ phân cấp giữa các chức danh công việc, kỹ năng tiên quyết (Prerequisite Skills), kỹ năng bổ trợ (Complementary Skills) và lộ trình phát triển thăng tiến (Career Trajectory). Từ đó, hệ thống không chỉ so khớp công việc hiện tại mà còn đóng vai trò là một Career Coach thông minh, hoạch định lộ trình học tập bù đắp kỹ năng còn thiếu (Skill Gap Bridging Roadmap) cho ứng viên.", bold_prefix="• Xây dựng Đồ thị Tri thức Nghề nghiệp Toàn diện (Enterprise Job Knowledge Graph): ")

    # 5.3.4
    add_heading_3(doc, "5.3.4 Tối ưu hóa Hạ tầng, Khả năng Mở rộng và Vận hành MLOps (Infrastructure & MLOps Pipeline)")
    add_body_p(doc, "Để đáp ứng khối lượng xử lý dữ liệu lớn ở môi trường sản xuất công nghiệp, kiến trúc hạ tầng sẽ được nâng cấp bài bản:")

    add_body_p(doc, "Chuyển đổi từ Docker Compose sang cụm Kubernetes hoàn chỉnh. Ứng dụng Horizontal Pod Autoscaler (HPA) để tự động co giãn số lượng Pods của Spring Boot Backend theo lưu lượng HTTP, và co giãn Python AI Workers theo độ dài hàng đợi Kafka Consumer Lag và mức sử dụng GPU. Cài đặt Istio Service Mesh để quản lý lưu lượng, quan sát dịch vụ (Observability) và mã hóa giao tiếp nội bộ bằng mTLS.", bold_prefix="• Điều phối Cụm Container quy mô lớn với Kubernetes (K8s) & Service Mesh: ")

    add_body_p(doc, "Ứng dụng MLflow và Weights & Biases để quản trị vòng đời mô hình học máy: tự động theo dõi phiên bản dữ liệu (Data Versioning), theo dõi siêu tham số (Hyperparameter Tracking), và kích hoạt tự động huấn luyện lại (Continuous Training) khi phát hiện hiện tượng trôi dữ liệu (Data Drift / Concept Drift) theo biến động thị trường.", bold_prefix="• Quy trình MLOps Khép kín (CI/CD/CT for AI Systems): ")

    add_body_p(doc, "Khi quy mô cơ sở dữ liệu vượt qua ngưỡng 10 triệu vector CV và JD, hệ thống sẽ tách biệt module lưu trữ vector ra khỏi PostgreSQL sang các cơ sở dữ liệu vector phân tán chuyên dụng như Milvus hoặc Qdrant Cluster, hỗ trợ phân vùng dữ liệu (Sharding) và sao lưu đa vùng (Multi-Region Replication).", bold_prefix="• Phân cụm Cơ sở dữ liệu Vector Chuyên biệt (Dedicated Distributed Vector Database): ")

    # 5.3.5
    add_heading_3(doc, "5.3.5 Mở rộng Hệ sinh thái Doanh nghiệp, Tính Công bằng và Bảo mật Nâng cao (Ecosystem & Ethical AI)")
    add_body_p(doc, "Đảm bảo các giá trị đạo đức trong ứng dụng Trí tuệ Nhân tạo và khả năng kết nối không rào cản với các phần mềm doanh nghiệp sẵn có:")

    add_body_p(doc, "Xây dựng hệ thống Open API và Webhook chuẩn hóa cho phép JobMatch AI tích hợp mượt mà với các phần mềm quản trị tuyển dụng phổ biến hàng đầu thế giới và tại Việt Nam (Workday, Greenhouse, Taleo, Base E-Hiring). Nhà tuyển dụng có thể nhận dữ liệu chấm điểm AI trực tiếp trên phần mềm nội bộ của doanh nghiệp mà không cần thay đổi thói quen quản lý.", bold_prefix="• Tích hợp Hai chiều với Hệ thống Quản trị Tuyển dụng Doanh nghiệp (ATS Integration): ")

    add_body_p(doc, "Áp dụng thuật toán che mờ dữ liệu định danh (Anonymization) trong vòng thẩm định hồ sơ sơ bộ: tự động ẩn tên, ảnh chân dung, ngày sinh, giới tính, tôn giáo và địa chỉ cư trú. Tính năng này giúp loại bỏ triệt để thiên kiến vô thức (Unconscious Bias) của người đánh giá, bảo đảm tiêu chuẩn quốc tế về Đa dạng, Công bằng và Hòa nhập (DE&I - Diversity, Equity, and Inclusion).", bold_prefix="• Tuyển dụng Ẩn danh và Đạo đức Trí tuệ Nhân tạo (Blind Recruitment & Fair AI): ")

    add_body_p(doc, "Nghiên cứu ứng dụng công nghệ sổ cái phân tán (Blockchain / Verifiable Credentials) để liên kết với các trường đại học, tổ chức giáo dục và trung tâm đào tạo công nghệ. Các chứng chỉ kỹ năng, đồ án tốt nghiệp và bằng cấp của ứng viên sẽ được ký số và xác thực tính nguyên bản, loại trừ hoàn toàn rủi ro gian lận hồ sơ năng lực.", bold_prefix="• Xác thực Năng lực Ứng viên trên Nền tảng Sổ cái Số (Verifiable Digital Credentials): ")

    # 5.3.6 Lộ trình triển khai chiến lược
    add_heading_3(doc, "5.3.6 Lộ trình triển khai chiến lược theo giai đoạn (Strategic Implementation Roadmap)")
    add_body_p(doc, "Nhằm hiện thực hóa các định hướng nêu trên một cách khoa học và tối ưu nguồn lực, nhóm tác giả xây dựng ma trận phân kỳ lộ trình phát triển dự án theo 3 giai đoạn chiến lược:")

    # Bảng 5.2
    add_table_caption(doc, "Bảng 5.2", "Ma trận phân kỳ lộ trình phát triển dự án JobMatch AI")
    tbl_road = doc.add_table(rows=4, cols=4)
    headers_road = ["Giai đoạn", "Mốc thời gian", "Trọng tâm Kỹ thuật & Công nghệ", "Kết quả Đầu ra Dự kiến (Deliverables)"]
    data_road = [
        [
            "Giai đoạn 1:\nTối ưu hóa & Hoàn thiện\n(Ngắn hạn)",
            "Quý 1 - Quý 2\nNăm 2027",
            "• Tinh chỉnh Domain Embedding tiếng Việt cho ngành IT.\n• Tích hợp OCR đa phương thức (LayoutLMv3) bóc tách CV đồ họa.\n• Thử nghiệm mô hình SLM LLaMA-3 On-Premise cho Fast Evaluation.",
            "• Tăng độ chính xác trích xuất CV lên 98.5%.\n• Cắt giảm thêm 40% chi phí gọi API đám mây.\n• Báo cáo đánh giá hiệu năng mô hình cục bộ."
        ],
        [
            "Giai đoạn 2:\nĐa phương thức & Mở rộng\n(Trung hạn)",
            "Quý 3 - Quý 4\nNăm 2027",
            "• Phát triển Mock Interview giọng nói qua WebRTC.\n• Phân tích thị giác máy tính nhận diện biểu cảm & ánh mắt.\n• Tích hợp In-browser Live Coding Sandbox cho phỏng vấn kỹ thuật.\n• Đóng gói triển khai hạ tầng trên Kubernetes Cluster.",
            "• Ra mắt tính năng phỏng vấn giọng nói độ trễ < 500ms.\n• Tự động đánh giá kỹ năng lập trình trực tiếp.\n• Hệ thống co giãn tự động ổn định đạt 99.9% Uptime."
        ],
        [
            "Giai đoạn 3:\nHệ sinh thái & Thương mại hóa\n(Dài hạn)",
            "Năm 2028\ntrở đi",
            "• Xây dựng Đồ thị Tri thức Nghề nghiệp (Neo4j Graph).\n• Mở rộng Open API kết nối ATS (Workday, Greenhouse).\n• Tích hợp tuyển dụng ẩn danh (DE&I) và xác thực chứng chỉ Blockchain.\n• Mở rộng tập dữ liệu cho toàn bộ các ngành nghề kinh tế - xã hội.",
            "• Trở thành nền tảng giải pháp tuyển dụng toàn diện B2B SaaS.\n• Khả năng chịu tải đồng thời hơn 1.000.000 người dùng.\n• Đạt chứng chỉ bảo mật quốc tế ISO/IEC 27001 & SOC 2."
        ]
    ]
    format_custom_table(tbl_road, [1.3, 1.1, 2.3, 2.3], headers_road, data_road, "E3F2FD")

    # 5.4 Lời kết
    add_heading_2(doc, "5.4 Lời kết (Concluding Remarks)")
    add_body_p(doc, "Dự án \"JobMatch - Hệ thống kết nối việc làm và giả lập phỏng vấn thông minh\" được hoàn thiện không chỉ mang ý nghĩa là một đồ án công nghệ thông tin chuyên sâu mà còn thể hiện tinh thần đón đầu làn sóng cách mạng công nghệ Trí tuệ Nhân tạo ứng dụng vào thực tiễn xã hội. Thông qua việc kết hợp nhuần nhuyễn giữa tư duy kiến trúc phần mềm vững chắc (Java Spring Boot, Event-Driven Architecture) với các đột phá học máy tiên tiến (pgvector, Hierarchical Navigable Small World, Google Gemini Foundation Models), hệ thống đã chứng minh được tính khả thi vượt trội trong việc giải quyết bài toán tuyển dụng đa chiều.")
    
    add_body_p(doc, "Với Ứng viên, JobMatch AI không chỉ mở ra cánh cửa tiếp cận cơ hội nghề nghiệp bình đẳng, chính xác mà còn đóng vai trò là một người cố vấn sự nghiệp (Career Mentor) tận tụy, đồng hành rèn luyện kỹ năng qua từng phiên phỏng vấn giả lập. Với Nhà tuyển dụng, nền tảng mang lại một công cụ sàng lọc khách quan, chuẩn xác, tiết kiệm hàng trăm giờ lao động thủ công và nâng cao chất lượng nguồn nhân lực đầu vào.")

    add_body_p(doc, "Dù chặng đường nghiên cứu trong phạm vi đồ án đã khép lại, những bài học kinh nghiệm, kiến thức chuyên môn và nền tảng kiến trúc vững chắc thu hoạch được sẽ là bệ phóng quan trọng để nhóm tác giả tiếp tục nuôi dưỡng, nâng cấp và hoàn thiện JobMatch AI thành một sản phẩm công nghệ hoàn chỉnh, đóng góp thiết thực cho công cuộc chuyển đổi số của thị trường lao động Việt Nam và quốc tế.")

if __name__ == '__main__':
    doc = docx.Document()
    
    script_dir = os.path.dirname(os.path.abspath(__file__))
    docs_dir = os.path.dirname(script_dir)
    
    # Configure margins matching master document: Top 2.5cm, Bottom 3.0cm, Left 2.5cm, Right 2.0cm
    section = doc.sections[0]
    section.top_margin = Pt(70.9)
    section.bottom_margin = Pt(85.05)
    section.left_margin = Pt(70.9)
    section.right_margin = Pt(56.7)
    
    build_chapter_5(doc)
    
    output_filename = os.path.join(docs_dir, "52300061_52300064_Chuong_5.docx")
    doc.save(output_filename)
    print(f"Successfully generated Chapter 5 at: {output_filename}")
    
    # Also save an alias file name for user convenience
    alias_filename = os.path.join(docs_dir, "Chuong_5_Ket_Luan_Va_Huong_Phat_Trien.docx")
    doc.save(alias_filename)
    print(f"Successfully saved alias at: {alias_filename}")
