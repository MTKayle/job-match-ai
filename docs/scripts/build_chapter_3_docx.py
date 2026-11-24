import os
import sys
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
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

def set_table_borders(table, color="B0BEC5", sz="4", val="single"):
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
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(12)
    p.paragraph_format.line_spacing = 1.3
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(16)
    run.font.bold = True
    run.font.color.rgb = RGBColor(13, 71, 161) # Deep navy
    return p

def add_heading_2(doc, text):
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

def add_image_with_caption(doc, img_path, fig_num_str, fig_title, desc_text=None, width_inch=6.0):
    if not os.path.exists(img_path):
        script_dir = os.path.dirname(os.path.abspath(__file__))
        docs_dir = os.path.dirname(script_dir)
        basename = os.path.basename(img_path)
        candidate = os.path.join(docs_dir, "diagrams", basename)
        if os.path.exists(candidate):
            img_path = candidate

    if os.path.exists(img_path):
        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(10)
        p_img.paragraph_format.space_after = Pt(4)
        run_img = p_img.add_run()
        run_img.add_picture(img_path, width=Inches(width_inch))
        
        # Caption
        p_cap = doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(2)
        p_cap.paragraph_format.space_after = Pt(6)
        
        r_fig = p_cap.add_run(fig_num_str + ": ")
        r_fig.font.name = 'Times New Roman'
        r_fig.font.size = Pt(11.5)
        r_fig.font.bold = True
        
        r_title = p_cap.add_run(fig_title)
        r_title.font.name = 'Times New Roman'
        r_title.font.size = Pt(11.5)
        r_title.font.italic = True
        
        if desc_text:
            p_desc = doc.add_paragraph()
            p_desc.paragraph_format.line_spacing = 1.25
            p_desc.paragraph_format.space_after = Pt(8)
            p_desc.paragraph_format.left_indent = Inches(0.2)
            p_desc.paragraph_format.right_indent = Inches(0.2)
            p_desc.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            
            r_dl = p_desc.add_run("Mô tả biểu đồ: ")
            r_dl.font.name = 'Times New Roman'
            r_dl.font.size = Pt(11)
            r_dl.font.bold = True
            r_dl.font.italic = True
            
            r_dt = p_desc.add_run(desc_text)
            r_dt.font.name = 'Times New Roman'
            r_dt.font.size = Pt(11)
            r_dt.font.italic = True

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
            # Align center for codes/short columns, justify for long text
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

def build_full_chapter_3(doc):
    # 1. Heading 1
    add_heading_1(doc, "CHƯƠNG 3: PHÂN TÍCH YÊU CẦU (REQUIREMENTS ANALYSIS)")
    
    # Lời mở đầu
    add_heading_3(doc, "LỜI MỞ ĐẦU CHƯƠNG 3")
    add_body_p(doc, "Phân tích yêu cầu là bước chuyển tiếp mang tính quyết định trong toàn bộ vòng đời phát triển phần mềm, đóng vai trò cầu nối chuyển hóa các ý tưởng và mục tiêu đề tài (đã xác định tại Chương 1) cùng nền tảng cơ sở lý thuyết (tại Chương 2) thành các đặc tả kỹ thuật chuẩn hóa, rõ ràng và có thể kiểm chứng được. Chương này là cơ sở nền tảng duy nhất để định hình Kiến trúc hệ thống (Chương 4), hiện thực hóa mã nguồn (Chương 5) và thiết lập kịch bản kiểm thử nghiệm thu (Chương 6).")
    add_body_p(doc, "Để đảm bảo tính khoa học và thực tiễn, phân tích yêu cầu của dự án JobMatch AI tập trung giải quyết triệt để hai câu hỏi cốt lõi:")
    add_body_p(doc, "Hệ thống sẽ phục vụ đối tượng nào? Xác định rõ các bên liên quan (Stakeholders), phân loại nhóm người dùng trực tiếp và gián tiếp, phân tích sâu sắc các 'nỗi đau' (pain points) thực tế và kỳ vọng nghiệp vụ riêng biệt của từng nhóm.", bold_prefix="1. ", bullet=True)
    add_body_p(doc, "Hệ thống cần thực hiện những tác vụ gì? Đặc tả tường minh danh mục yêu cầu chức năng (Functional Requirements), yêu cầu phi chức năng (Non-Functional Requirements) với chỉ số định lượng cụ thể, các biểu đồ mô hình hóa phần mềm chuẩn UML (Use Case, Sequence, Activity, State Machine) và các yêu cầu đặc thù của hệ thống AI hiện đại (Tính công bằng, đạo đức, giải thích được và kiểm soát chi phí điện toán).", bold_prefix="2. ", bullet=True)

    # 3.1 Yêu cầu người dùng
    add_heading_2(doc, "3.1 Yêu cầu từ người dùng (User Requirements)")
    
    add_heading_3(doc, "3.1.1 Nhận diện các bên liên quan (Stakeholder Identification)")
    add_body_p(doc, "Hệ thống JobMatch AI được xây dựng theo mô hình hai chiều B2C (Business-to-Consumer) và B2B (Business-to-Business), phục vụ 3 nhóm tác nhân chính (Stakeholders) cùng 1 tác nhân hệ thống tự động:")
    
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_1.png",
        "Hình 3.1",
        "Sơ đồ cấu trúc các bên liên quan (Stakeholders) trong hệ thống JobMatch AI",
        "Sơ đồ Hình 3.1 phân định rõ ranh giới và trách nhiệm của 3 nhóm tác nhân con người tương tác trực tiếp với giao diện người dùng (Ứng viên B2C, Nhà tuyển dụng B2B, Quản trị viên Admin) cùng tác nhân nền tảng là Dịch vụ AI & LLM phối hợp bất đồng bộ để thực hiện các tác vụ tính toán thông minh nặng.",
        width_inch=6.0
    )
    
    add_heading_3(doc, "3.1.2 Phân tích chi tiết vai trò và yêu cầu của từng nhóm người dùng")
    
    add_heading_4(doc, "A. Nhóm Ứng viên («Candidate» - Người dùng cá nhân B2C)")
    add_body_p(doc, "Ứng viên là các kỹ sư phần mềm, chuyên viên công nghệ thông tin hoặc sinh viên mới tốt nghiệp tìm kiếm cơ hội nghề nghiệp. Nhóm người dùng này gặp phải các khó khăn lớn trên các nền tảng tuyển dụng truyền thống: (1) Rải hồ sơ hàng loạt nhưng không rõ lý do bị từ chối; (2) Không biết mình còn thiếu kỹ năng gì so với yêu cầu nhà tuyển dụng; (3) Thiếu môi trường cọ xát phỏng vấn kỹ thuật thực tế. Do đó, Ứng viên đặt ra các yêu cầu cốt lõi đối với hệ thống:")
    add_body_p(doc, "Ứng viên cần khả năng lưu trữ đồng thời nhiều phiên bản CV chuyên biệt (ví dụ: một CV tập trung Frontend React, một CV Fullstack Java-Spring, hoặc CV Tiếng Anh/Tiếng Việt) để ứng tuyển phù hợp vào các vị trí khác nhau mà không làm nhiễu hồ sơ gốc. Hệ thống phải tiếp nhận tệp định dạng chuẩn PDF (kích thước tối đa 10 MB), tự động trích xuất các trường thông tin có cấu trúc. Đồng thời trang bị cơ chế phát hiện tệp trùng lặp tức thì trong thời gian dưới 2 ms nhằm bảo vệ tài nguyên AI và tiết kiệm thời gian cho người dùng.", bold_prefix="1. Quản lý CV đa phiên bản linh hoạt (Multi-CV Management): ")
    add_body_p(doc, "Ứng viên cần biết chính xác điểm tương thích giữa CV của mình và một tin tuyển dụng (JD) cụ thể trước khi quyết định nộp đơn. Điểm số không thể là một con số 'hộp đen', mà phải đi kèm lời giải thích tự nhiên, minh bạch: Danh sách kỹ năng đáp ứng tốt (Matched Skills), danh sách kỹ năng còn thiếu (Missing Skills / Skill Gap), và lời khuyên định hướng (Career Coach Advice) gợi ý các công nghệ cần bổ sung để gia tăng tỷ lệ trúng tuyển.", bold_prefix="2. Đo lường độ tương thích và Phân tích khoảng cách kỹ năng (Match Scoring & Skill Gap): ")
    add_body_p(doc, "Ứng viên cần một không gian luyện tập phỏng vấn an toàn, thực tế trước khi bước vào vòng phỏng vấn chính thức với doanh nghiệp. Trợ lý AI đóng vai trò người phỏng vấn kỹ thuật, tự động tổng hợp thông tin từ CV, JD và danh sách lỗ hổng kỹ năng để đặt câu hỏi xoáy sâu vào điểm yếu. Cung cấp phản hồi đánh giá tức thì (Instant Feedback) sau từng câu trả lời theo cấu trúc STAR và xuất báo cáo tổng kết buổi phỏng vấn.", bold_prefix="3. Giả lập phỏng vấn kỹ thuật tương tác thích ứng (Adaptive AI Mock Interview): ")
    add_body_p(doc, "Ứng viên cần theo dõi trạng thái đơn ứng tuyển minh bạch theo thời gian thực (Đã nộp -> Đang sàng lọc -> Danh sách ngắn -> Mời phỏng vấn -> Trúng tuyển / Từ chối). Ứng viên có quyền cập nhật đổi file CV khi đơn còn ở bước tiếp nhận ban đầu (APPLIED). Tuy nhiên, khi Nhà tuyển dụng đã bắt đầu xét duyệt hồ sơ, hệ thống phải kích hoạt cơ chế khóa để đảm bảo tính công bằng và toàn vẹn dữ liệu.", bold_prefix="4. Theo dõi vòng đời đơn nộp và Bảo đảm tính toàn vẹn hồ sơ (Application Tracking & Locking): ")

    add_heading_4(doc, "B. Nhóm Nhà tuyển dụng («Recruiter» - Khách hàng doanh nghiệp B2B)")
    add_body_p(doc, "Nhà tuyển dụng là các chuyên viên nhân sự (HR), Trưởng nhóm kỹ thuật (Engineering Lead) hoặc Ban giám đốc của các doanh nghiệp đối tác. Khó khăn lớn nhất của nhóm này là tình trạng 'bội thực hồ sơ' (spam CV) với chất lượng không đồng đều, tốn trung bình 3-5 phút cho mỗi CV chỉ để loại các hồ sơ không phù hợp. Nhà tuyển dụng đặt ra các yêu cầu khắt khe:")
    add_body_p(doc, "Hỗ trợ công cụ biên soạn tin tuyển dụng trực quan, chuẩn hóa các trường thông tin: Vị trí, cấp bậc (Intern, Fresher, Junior, Middle, Senior, Lead), hình thức làm việc (Full-time, Remote, Hybrid), dải lương, địa điểm. Hệ thống tự động phân tách và chuẩn hóa danh mục kỹ năng bắt buộc (Must-have) và kỹ năng ưu tiên (Nice-to-have). Quản lý phiên bản tự động (Job Versioning) mỗi khi thay đổi tiêu chuẩn tin tuyển dụng đã công bố.", bold_prefix="1. Soạn thảo và Quản lý vòng đời tin tuyển dụng (JD Lifecycle Management): ")
    add_body_p(doc, "Khi có hàng trăm hồ sơ nộp về một vị trí, hệ thống phải tự động tính toán điểm tương thích ngữ nghĩa và sắp xếp danh sách ứng viên từ cao xuống thấp trong thời gian tính bằng mili-giây. Cung cấp bộ lọc đa tiêu chí: Lọc theo khoảng điểm phù hợp, cấp độ kinh nghiệm, kỹ năng cốt lõi và trạng thái đơn nộp.", bold_prefix="2. Sàng lọc và Tự động xếp hạng ứng viên tức thì (Candidate Screening & Ranking): ")
    add_body_p(doc, "Nhà tuyển dụng cần một trợ lý AI thẩm định độc lập đóng vai trò 'Bar Raiser': Phát hiện các dấu hiệu bất thường, mâu thuẫn thời gian hoặc thổi phồng năng lực trong CV ('cờ đỏ' - Red Flags). Tự động sinh bộ câu hỏi phỏng vấn kỹ thuật khai thác trực tiếp vào các điểm nghi vấn trong CV. Yêu cầu bảo mật tuyệt đối Zero Data Leakage: Toàn bộ báo cáo thẩm định rủi ro và câu hỏi phỏng vấn mật là tuyệt mật đối với ứng viên.", bold_prefix="3. Thẩm định hồ sơ chuyên sâu chuẩn doanh nghiệp (Bar Raiser Vetting): ")
    add_body_p(doc, "Thực hiện thao tác chuyển trạng thái ứng viên mượt mà trên giao diện bảng Kanban hoặc danh sách. Ghi chú đánh giá nội bộ, xếp lịch phỏng vấn và gửi thông báo tự động cho ứng viên.", bold_prefix="4. Quản lý quy trình phỏng vấn (Hiring Pipeline Management): ")

    add_heading_4(doc, "C. Nhóm Quản trị viên («Admin» - Vận hành hệ thống)")
    add_body_p(doc, "Quản trị viên là đội ngũ kỹ thuật và vận hành nền tảng, chịu trách nhiệm bảo đảm an ninh, tính liên tục của dịch vụ và tối ưu hóa chi phí:")
    add_body_p(doc, "Quản lý danh mục người dùng, khóa hoặc kích hoạt tài khoản khi có dấu hiệu vi phạm điều khoản sử dụng. Kiểm soát tính hợp lệ của cơ chế phân quyền dựa trên vai trò (RBAC), ngăn chặn triệt để tình trạng leo thang đặc quyền.", bold_prefix="1. Quản trị người dùng và Phân quyền (User & IAM Governance): ")
    add_body_p(doc, "Giám sát các tin tuyển dụng được xuất bản trên toàn hệ thống, tự động quét và cảnh báo các nội dung có dấu hiệu lừa đảo, đa cấp hoặc vi phạm chính sách lao động. Có thẩm quyền gỡ bỏ hoặc đóng các tin tuyển dụng vi phạm.", bold_prefix="2. Kiểm duyệt nội dung tin tuyển dụng (Job Content Moderation): ")
    add_body_p(doc, "Theo dõi trạng thái hoạt động của cụm dịch vụ phân tán: Java Spring Boot Core, Python FastAPI AI Engine, PostgreSQL pgvector, Apache Kafka. Giám sát độ trễ tiêu thụ sự kiện (Kafka Consumer Lag), tỷ lệ bóc tách CV thành công, tỷ lệ Cache Hit của cơ chế chống trùng lặp dữ liệu.", bold_prefix="3. Giám sát hạ tầng và Đường ống dữ liệu (Infrastructure & Pipeline Observability): ")
    add_body_p(doc, "Thiết lập hạn ngạch số lượt gọi API mô hình ngôn ngữ lớn (Gemini LLM) cho từng cấp độ tài khoản (ví dụ: giới hạn số lượt Deep Match và Mock Interview mỗi ngày của ứng viên), bảo vệ hệ thống khỏi tấn công cạn kiệt tài nguyên.", bold_prefix="4. Quản lý hạn mức và Kiểm soát chi phí Token (Quota & Token Governance): ")

    # User Stories Table
    add_heading_3(doc, "3.1.3 Bảng User Stories và Kịch bản nghiệm thu kiểm thử (Acceptance Criteria)")
    add_body_p(doc, "Các yêu cầu người dùng được mô hình hóa theo định dạng chuẩn Agile User Story kèm kịch bản kiểm thử nghiệm thu theo cú pháp Given - When - Then:")
    
    add_table_caption(doc, "Bảng 3.1", "Danh sách User Stories và Kịch bản nghiệm thu kiểm thử (Acceptance Criteria)")
    
    us_headers = ["Mã Story", "Tác nhân", "Câu chuyện người dùng (User Story)", "Kịch bản nghiệm thu (Acceptance Criteria)"]
    us_data = [
        ["US-01", "Candidate", "Là một Ứng viên, tôi muốn tải lên CV định dạng PDF để hệ thống tự động bóc tách kỹ năng, học vấn và kinh nghiệm vào hồ sơ.", "Given: Ứng viên đã đăng nhập tài khoản hợp lệ.\nWhen: Tải lên file PDF dung lượng <= 10 MB.\nThen: Hệ thống lưu trữ an toàn, bóc tách JSON qua Gemini trong <= 20s và chuyển trạng thái PARSED."],
        ["US-02", "Candidate", "Là một Ứng viên, tôi muốn hệ thống nhận diện tức thì nếu tôi tải lại CV cũ để không phải chờ đợi phân tích lại.", "Given: Ứng viên đã có file CV tải lên trước đó.\nWhen: Tải lại file có mã băm nhị phân SHA-256 trùng khớp.\nThen: Nhận diện trùng lặp trong <= 2ms, tái sử dụng dữ liệu cũ, không phát sinh token AI."],
        ["US-03", "Candidate", "Là một Ứng viên, tôi muốn xem điểm tương thích và kỹ năng còn thiếu với một JD cụ thể để biết mình cần bổ sung gì.", "Given: Ứng viên có ít nhất 1 CV hợp lệ.\nWhen: Mở trang chi tiết việc làm đang mở tuyển.\nThen: Hiển thị điểm Fast Match (0-100%), danh sách Missing Skills và phân tích chi tiết từ AI Career Coach."],
        ["US-04", "Candidate", "Là một Ứng viên, tôi muốn tham gia phỏng vấn thử với AI bám sát điểm yếu của mình để rèn luyện phản xạ.", "Given: Chọn 1 CV và 1 JD mục tiêu.\nWhen: Bấm 'Bắt đầu phỏng vấn AI'.\nThen: AI đặt câu hỏi chuyên môn thích ứng; ứng viên trả lời; nhận phản hồi tức thì chuẩn STAR; xuất báo cáo tổng kết buổi phỏng vấn."],
        ["US-05", "Candidate", "Là một Ứng viên, tôi muốn đổi file CV đã nộp khi đơn chưa được duyệt và nhận thông báo khóa khi đã xét duyệt.", "Given: Đơn nộp ở trạng thái APPLIED.\nWhen: Ứng viên đổi sang CV khác.\nThen: Cập nhật thành công. Nếu đơn đã chuyển sang SCREENING, hệ thống từ chối và báo lỗi HTTP 409 Conflict."],
        ["US-06", "Recruiter", "Là một Nhà tuyển dụng, tôi muốn đăng tin tuyển dụng mới với các tiêu chí kỹ thuật rõ ràng.", "Given: Recruiter thuộc công ty hợp lệ.\nWhen: Soạn thảo vị trí, dải lương, kỹ năng và bấm 'Xuất bản'.\nThen: Lưu tin với trạng thái PUBLISHED, AI tự động vector hóa JD và kích hoạt sự kiện Kafka."],
        ["US-07", "Recruiter", "Là một Nhà tuyển dụng, tôi muốn danh sách ứng viên nộp hồ sơ được tự động xếp hạng theo độ tương thích.", "Given: Tin tuyển dụng có nhiều hồ sơ nộp về.\nWhen: Mở bảng quản lý đơn ứng tuyển.\nThen: Danh sách sắp xếp tự động theo điểm Fast Match giảm dần; hỗ trợ bộ lọc nâng cao đa tiêu chí."],
        ["US-08", "Recruiter", "Là một Nhà tuyển dụng, tôi muốn nhận báo cáo thẩm định AI chuyên sâu phát hiện cờ đỏ (Red Flags) của ứng viên.", "Given: Đơn ứng tuyển hợp lệ thuộc quyền quản lý của công ty.\nWhen: Yêu cầu 'AI Bar Raiser Vetting'.\nThen: Hiển thị phân tích rủi ro hồ sơ (Red Flags) và bộ câu hỏi phỏng vấn chuyên biệt tuyệt mật đối với ứng viên."],
        ["US-09", "Admin", "Là một Quản trị viên, tôi muốn kiểm soát hạn mức gọi AI để bảo vệ ngân sách vận hành hệ thống.", "Given: Đăng nhập với quyền ADMIN.\nWhen: Thiết lập hạn ngạch Token / lượt gọi trong ngày.\nThen: Hệ thống tự động từ chối yêu cầu vượt hạn mức với mã phản hồi HTTP 429 Too Many Requests."]
    ]
    tbl_us = doc.add_table(rows=len(us_data) + 1, cols=4)
    format_custom_table(tbl_us, [0.8, 1.0, 2.2, 2.5], us_headers, us_data)

    # 3.2 Yêu cầu chức năng
    add_heading_2(doc, "3.2 Yêu cầu chức năng (Functional Requirements)")
    add_body_p(doc, "Toàn bộ hệ thống JobMatch AI được module hóa thành 8 phân hệ chức năng cốt lõi (Functional Requirement Modules - FR-M01 đến FR-M08), ánh xạ trực tiếp và chuẩn xác với cấu trúc mã nguồn Java Spring Boot và Python FastAPI:")

    add_heading_3(doc, "3.2.1 FR-M01: Quản trị Định danh & Kiểm soát Truy cập (Auth & RBAC)")
    add_body_p(doc, "Cho phép người dùng đăng ký tài khoản mới với sự phân định vai trò rõ ràng: ROLE_CANDIDATE (Ứng viên) hoặc ROLE_RECRUITER (Nhà tuyển dụng). Kiểm tra định dạng email và độ mạnh mật khẩu (tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt).", bold_prefix="FR-01.1 (Đăng ký tài khoản phân định vai trò): ")
    add_body_p(doc, "Mật khẩu người dùng bắt buộc được mã hóa một chiều bằng thuật toán Argon2id hoặc BCrypt với hệ số chi phí (Cost Factor 12) tối ưu, chống các cuộc tấn công Rainbow Table và dò vét cạn.", bold_prefix="FR-01.2 (Mã hóa mật khẩu thích ứng): ")
    add_body_p(doc, "Cấp phát cặp Access Token (thời hạn 15-30 phút) và Refresh Token (thời hạn 7 ngày). Cung cấp API làm mới token (/api/v1/auth/refresh) hỗ trợ cơ chế luân chuyển (Token Rotation), tự động vô hiệu hóa token cũ khi phát hiện hành vi tái sử dụng trái phép.", bold_prefix="FR-01.3 (Quản lý phiên làm việc bằng JWT Token Rotation): ")
    add_body_p(doc, "Thiết lập ranh giới tài nguyên bảo mật nghiêm ngặt thông qua Spring Security Filter Chain: CANDIDATE chỉ truy cập dữ liệu cá nhân; RECRUITER chỉ xem các đơn nộp vào công ty của mình; ADMIN có toàn quyền quản trị và giám sát.", bold_prefix="FR-01.4 (Kiểm soát truy cập dựa trên vai trò - RBAC): ")

    add_heading_3(doc, "3.2.2 FR-M02: Quản lý Hồ sơ Ứng viên & CV Đa phiên bản (Candidate & Multi-CV)")
    add_body_p(doc, "Hỗ trợ nhận tệp tải lên định dạng PDF, kích thước tối đa 10 MB. Hệ thống kiểm tra chữ ký tệp nhị phân (Magic Bytes %PDF-) để loại bỏ hoàn toàn các tệp thực thi giả mạo đuôi file. Tên tệp lưu trữ được thay thế bằng chuỗi ngẫu nhiên UUIDv4.", bold_prefix="FR-02.1 (Tải lên CV PDF an toàn): ")
    add_body_p(doc, "Tầng 1 (Binary Hash): Backend Java tính toán SHA-256(file_bytes), tái sử dụng ngay kết quả bóc tách cũ trong < 2ms nếu trùng lặp. Tầng 2 (Normalized Text Hash): AI Service chuẩn hóa văn bản và tính SHA-256(normalized_text), tái sử dụng ngay bộ vector nhúng hiện hữu nếu văn bản giống nhau 100%, tiết kiệm 100% token LLM.", bold_prefix="FR-02.2 (Cơ chế chống trùng lặp 2 tầng - Two-Tier Deduplication): ")
    add_body_p(doc, "AI Service sử dụng pypdf đọc văn bản và đưa qua Gemini với cơ chế ép kiểu Schema đầu ra (Structured Outputs), bảo đảm dữ liệu trả về 100% tuân thủ cấu trúc JSON: Kỹ năng chuyên môn, kỹ năng mềm, lịch sử kinh nghiệm, học vấn và chứng chỉ nghề nghiệp.", bold_prefix="FR-02.3 (Bóc tách dữ liệu có cấu trúc bằng Structured Outputs): ")
    add_body_p(doc, "Quản lý tiến trình xử lý CV theo chu trình: UPLOADED -> PARSING -> PARSED (hoặc FAILED). Hỗ trợ đánh dấu phiên bản CV đang được ưu tiên (is_primary = true) hoặc đưa vào trạng thái lưu trữ (ARCHIVED).", bold_prefix="FR-02.4 (Máy trạng thái vòng đời CV - CvStatus): ")
    add_body_p(doc, "Tính năng tự động điền (Auto-fill) thông tin từ CV vào candidate_profiles chỉ kích hoạt duy nhất một lần khi ứng viên mới tạo tài khoản. Các lần tải CV sau chỉ tạo bản ghi cvs mới, tuyệt đối không bao giờ ghi đè lên các chỉnh sửa thủ công của ứng viên.", bold_prefix="FR-02.5 (Bảo vệ dữ liệu chỉnh sửa thủ công - Onboarding Protection): ")

    add_heading_3(doc, "3.2.3 FR-M03: Quản lý Tuyển dụng & Vòng đời Tin tuyển dụng (Recruitment & Job Lifecycle)")
    add_body_p(doc, "Cung cấp các chức năng cập nhật thông tin công ty: Tên pháp nhân, logo thương hiệu, địa chỉ văn phòng, trang web, quy mô nhân sự và giới thiệu môi trường làm việc.", bold_prefix="FR-03.1 (Quản lý hồ sơ doanh nghiệp): ")
    add_body_p(doc, "Nhập thông tin việc làm: Tiêu đề, cấp bậc (JobLevel: INTERN, FRESHER, JUNIOR, MIDDLE, SENIOR, LEAD), hình thức làm việc (JobType: FULL_TIME, PART_TIME, CONTRACT, REMOTE, HYBRID), dải lương. Phân loại kỹ năng bắt buộc (Must-have) và ưu tiên (Nice-to-have).", bold_prefix="FR-03.2 (Biên tập và xuất bản tin tuyển dụng): ")
    add_body_p(doc, "Khi tin tuyển dụng được công bố, hệ thống tự động bóc tách và gọi mô hình nhúng để sinh vector ngữ nghĩa 768 chiều lưu vào bảng job_embeddings.", bold_prefix="FR-03.3 (Vector hóa nội dung JD): ")
    add_body_p(doc, "Quản lý trạng thái tin tuyển dụng nghiêm ngặt: DRAFT (Biên tập nội bộ), PUBLISHED (Công khai nhận đơn), CLOSED (Tạm dừng nhận đơn), ARCHIVED (Lưu trữ lịch sử).", bold_prefix="FR-03.4 (Máy trạng thái tin tuyển dụng - JobStatus): ")
    add_body_p(doc, "Mỗi khi Nhà tuyển dụng chỉnh sửa các yêu cầu kỹ năng cốt lõi của tin tuyển dụng đã công bố, hệ thống tự động tăng trường jobs.version để bảo lưu tính nhất quán lịch sử cho các hồ sơ đã nộp trước đó.", bold_prefix="FR-03.5 (Quản lý phiên bản tin tuyển dụng - Job Versioning): ")

    add_heading_3(doc, "3.2.4 FR-M04: So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching Engine)")
    add_body_p(doc, "Hệ thống vector hóa 6 phân đoạn độc lập của CV và JD bằng text-embedding-004 (768 chiều). Sử dụng chỉ mục HNSW trên pgvector để tính toán độ tương đồng Cosine theo trọng số: Score = 0.5*Skill + 0.3*Exp + 0.2*Edu. Trả về kết quả tức thì trong < 200 ms cho hàng ngàn bản ghi.", bold_prefix="FR-04.1 (Tầng 1 - Fast Match bằng Vector Cosine Similarity): ")
    add_body_p(doc, "Áp dụng kỹ thuật cắt tỉa token thông minh (Fast Hint Token Pruning): Chỉ chuyển các sai lệch kỹ năng và điểm yếu phát hiện từ Tầng 1 vào prompt, cắt giảm 70% lượng token đầu vào gửi đến Gemini. AI đóng vai trò Chuyên gia tư vấn nghề nghiệp: Giải thích điểm số, chỉ rõ Missing Skills và hướng dẫn cải thiện CV. Lưu độc lập tại candidate_job_insights.", bold_prefix="FR-04.2 (Tầng 2 - Deep Match B2C: Career Coach cho Ứng viên): ")
    add_body_p(doc, "AI đóng vai trò Chuyên gia thẩm định kỹ thuật cấp cao: Nhận diện cờ đỏ (Red Flags) mâu thuẫn thời gian, đánh giá mức độ tương xứng kinh nghiệm, tự động sinh bộ câu hỏi phỏng vấn kỹ thuật cho nhà tuyển dụng. Lưu độc lập tại recruiter_application_screenings. Cam kết Zero Data Leakage: Ứng viên không bao giờ nhìn thấy dữ liệu thẩm định và câu hỏi phỏng vấn mật của nhà tuyển dụng.", bold_prefix="FR-04.3 (Tầng 2 - Deep Match B2B: Bar Raiser Vetting cho Doanh nghiệp): ")

    add_heading_3(doc, "3.2.5 FR-M05: Gợi ý Việc làm Cá nhân hóa (Hybrid Recommendation System)")
    add_body_p(doc, "Sử dụng vector đại diện năng lực tổng hợp của ứng viên (candidate_profile_embeddings) để quét tìm và đề xuất danh sách Top-K công việc có độ tương thích cao nhất đang ở trạng thái PUBLISHED.", bold_prefix="FR-05.1 (Gợi ý việc làm thời gian thực bằng Vector tương đồng): ")
    add_body_p(doc, "Kết hợp tìm kiếm ngữ nghĩa với các điều kiện lọc thực tế: Địa điểm làm việc, mức lương kỳ vọng, hình thức làm việc (Remote / Hybrid / On-site).", bold_prefix="FR-05.2 (Bộ lọc cứng kết hợp - Hard Filtering): ")
    add_body_p(doc, "Tiến trình Cron chạy ngầm định kỳ tính toán trước ma trận gợi ý việc làm cho các tài khoản tích cực hoạt động, lưu vào bảng đệm kết quả để thời gian tải trang gợi ý ban đầu đạt mức dưới 300 ms.", bold_prefix="FR-05.3 (Tính toán gợi ý theo lô định kỳ - Batch Cron Recommender): ")

    add_heading_3(doc, "3.2.6 FR-M06: Quản lý Đơn ứng tuyển & Khóa trạng thái (Application Lifecycle & Status-Based Locking)")
    add_body_p(doc, "Cho phép ứng viên chọn 1 bản CV phù hợp trong danh mục Multi-CV để nộp vào tin tuyển dụng đang mở. Chụp lại Snapshot điểm Fast Match tại thời điểm nộp và lưu vào bảng application_matches.", bold_prefix="FR-06.1 (Nộp đơn ứng tuyển): ")
    add_body_p(doc, "Kiểm soát chu trình xét duyệt hồ sơ tuân thủ nghiêm ngặt máy trạng thái nghiệp vụ (định nghĩa tại ApplicationService.java): APPLIED -> SCREENING -> SHORTLISTED -> INTERVIEW -> ACCEPTED / REJECTED. Hồ sơ có thể chuyển sang REJECTED từ bất kỳ bước nào.", bold_prefix="FR-06.2 (Máy trạng thái đơn ứng tuyển - ApplicationStatus): ")
    add_body_p(doc, "Khi đơn ở trạng thái APPLIED (is_locked = false), ứng viên có quyền cập nhật đổi sang tệp CV khác. Ngay khi Nhà tuyển dụng chuyển trạng thái đơn sang bước tiếp theo (SCREENING, SHORTLISTED...), hệ thống lập tức kích hoạt cờ khóa is_locked = true. Mọi yêu cầu đổi CV khi is_locked = true đều bị chặn lại và ném ngoại lệ ApplicationLockedException (HTTP 409 Conflict: 'Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV').", bold_prefix="FR-06.3 (Cơ chế Khóa trạng thái bất biến - Status-Based Locking): ")

    add_heading_3(doc, "3.2.7 FR-M07: Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview)")
    add_body_p(doc, "Thiết lập phiên phỏng vấn ảo dựa trên sự kết hợp của 3 nguồn dữ liệu: CV ứng viên đã chọn + JD mục tiêu + Danh sách lỗ hổng kỹ năng (Skill Gap) từ bước so khớp Tầng 1.", bold_prefix="FR-07.1 (Khởi tạo phiên phỏng vấn thông minh): ")
    add_body_p(doc, "Trợ lý AI đóng vai trò Người phỏng vấn công nghệ, đặt câu hỏi mở đầu dựa trên điểm còn thiếu trong hồ sơ. Nếu ứng viên trả lời sơ sài -> AI hỏi đào sâu (Drill-down); nếu trả lời tốt -> AI nâng cao độ khó hoặc chuyển sang khía cạnh chuyên môn khác.", bold_prefix="FR-07.2 (Dẫn dắt câu hỏi thích ứng theo ngữ cảnh - Adaptive Questioning): ")
    add_body_p(doc, "Sau mỗi lượt trả lời, hệ thống chấm điểm nhanh và cung cấp phản hồi tức thì gồm: Điểm đạt, điểm thiếu sót và hướng dẫn cách trả lời chuẩn theo cấu trúc STAR.", bold_prefix="FR-07.3 (Phản hồi đánh giá theo từng lượt hỏi đáp - Per-turn Instant Feedback): ")
    add_body_p(doc, "Khi kết thúc phiên (5-7 câu), AI tổng hợp toàn bộ lịch sử đối thoại, xuất báo cáo điểm số tổng quan (0-100), đánh giá năng lực tư duy, kỹ năng chuyên môn, khả năng giao tiếp và đề xuất kế hoạch ôn tập kỹ thuật.", bold_prefix="FR-07.4 (Báo cáo tổng kết phiên phỏng vấn): ")

    add_heading_3(doc, "3.2.8 FR-M08: Quản trị Hệ thống & Sự kiện Bất đồng bộ (Admin & Event-driven Bus)")
    add_body_p(doc, "Phân tách các tác vụ tính toán nặng khỏi chu trình xử lý HTTP request bằng hàng đợi thông điệp với 3 topic chính: jobmatch.cv-events, jobmatch.job-events, jobmatch.application-events.", bold_prefix="FR-08.1 (Truyền thông sự kiện bất đồng bộ qua Apache Kafka): ")
    add_body_p(doc, "Cung cấp giao diện trực quan cho Admin quản lý người dùng, xem danh mục tin tuyển dụng, khóa tài khoản vi phạm và theo dõi nhật ký hệ thống.", bold_prefix="FR-08.2 (Bảng điều khiển quản trị tập trung): ")
    add_body_p(doc, "Cấu hình số lượt gọi Deep Match và Mock Interview tối đa cho từng nhóm người dùng mỗi ngày, ngăn chặn hành vi spam phá hoại và bảo đảm chi phí điện toán không vượt ngân sách.", bold_prefix="FR-08.3 (Quản trị hạn ngạch Token & Rate Limiting): ")

    # 3.3 Yêu cầu phi chức năng
    add_heading_2(doc, "3.3 Yêu cầu phi chức năng (Non-Functional Requirements)")
    add_body_p(doc, "Yêu cầu phi chức năng thiết lập các tiêu chuẩn chất lượng định lượng mà hệ thống phải đáp ứng trong quá trình vận hành thực tế:")

    add_table_caption(doc, "Bảng 3.2", "Danh mục Chỉ số Định lượng Yêu cầu Phi chức năng (Non-Functional Requirements)")
    nfr_headers = ["Nhóm yêu cầu", "Mã NFR", "Nội dung yêu cầu chi tiết", "Tiêu chí định lượng (Target Metric)"]
    nfr_data = [
        ["Hiệu năng & Độ trễ\n(Performance)", "NFR-P01", "Thời gian phản hồi của các API nghiệp vụ CRUD thông thường.", "95th percentile <= 500 ms tại tải bình thường."],
        ["Hiệu năng & Độ trễ", "NFR-P02", "Thời gian nhận diện tệp tải lên trùng lặp (Deduplication).", "<= 2 ms qua kiểm tra SHA-256 (0 token LLM)."],
        ["Hiệu năng & Độ trễ", "NFR-P03", "Thời gian xử lý Pipeline bóc tách PDF và sinh vector CV.", "<= 15 - 20 giây (xử lý bất đồng bộ qua Kafka)."],
        ["Hiệu năng & Độ trễ", "NFR-P04", "Tốc độ tính toán tương đồng Cosine trên pgvector (Fast Match).", "<= 200 ms cho tập dữ liệu 10.000 tin tuyển dụng."],
        ["Hiệu năng & Độ trễ", "NFR-P05", "Độ trễ phản hồi mỗi lượt hỏi đáp phỏng vấn ảo Mock Interview.", "<= 3 - 5 giây khi giao tiếp với mô hình Gemini."],
        ["Hiệu năng & Độ trễ", "NFR-P06", "Mức độ cắt giảm token qua kỹ thuật Fast Hint Token Pruning.", "Cắt giảm 60% - 75% lượng token đầu vào gửi đến LLM."],
        ["Bảo mật & Toàn vẹn\n(Security & Privacy)", "NFR-S01", "Mã hóa mật khẩu người dùng lưu trữ trong cơ sở dữ liệu.", "Thuật toán Argon2id / BCrypt (Cost Factor 12)."],
        ["Bảo mật & Toàn vẹn", "NFR-S02", "Cơ chế quản lý phiên làm việc và xác thực người dùng.", "JWT Rotation (Access Token 15-30p, Refresh Token 7d)."],
        ["Bảo mật & Toàn vẹn", "NFR-S03", "Phân lập dữ liệu đánh giá tuyển dụng (Zero Data Leakage).", "Cách ly 100% dữ liệu giữa B2C Insights và B2B Vetting."],
        ["Bảo mật & Toàn vẹn", "NFR-S04", "An toàn tệp tin tải lên và phòng chống tấn công Path Traversal.", "Đổi tên tệp thành UUIDv4, kiểm tra chữ ký Magic Bytes."],
        ["Bảo mật & Toàn vẹn", "NFR-S05", "Mã hóa đường truyền và bảo vệ khóa định danh dịch vụ.", "Bắt buộc HTTPS (TLS 1.3), mã hóa biến môi trường .env."],
        ["Khả năng mở rộng\n(Scalability)", "NFR-SC01", "Khả năng chịu tải đồng thời của hệ thống (Concurrency).", "Đáp ứng tối thiểu 1.000 người dùng đồng thời."],
        ["Khả năng mở rộng", "NFR-SC02", "Khả năng hấp thụ đột biến tải nộp hồ sơ (Load Leveling).", "Tiếp nhận >= 100 đơn nộp/phút qua bộ đệm Kafka."],
        ["Khả năng mở rộng", "NFR-SC03", "Khả năng mở rộng cơ sở dữ liệu không gian vector pgvector.", "Duy trì hiệu năng tìm kiếm ổn định với >= 500.000 vector."],
        ["Độ tin cậy & Sẵn sàng\n(Reliability)", "NFR-R01", "Tỷ lệ khả dụng của toàn bộ hệ sinh thái dịch vụ (Uptime).", "Đạt mức tối thiểu 99.5% trong điều kiện chuẩn."],
        ["Độ tin cậy & Sẵn sàng", "NFR-R02", "Tính toàn vẹn của quy tắc khóa trạng thái đơn nộp.", "100% chặn đứng hành vi sửa đổi CV khi đơn >= SCREENING."],
        ["Độ tin cậy & Sẵn sàng", "NFR-R03", "Mức độ bao phủ kiểm thử tự động (Automated Test Coverage).", "Đạt >= 85% độ bao phủ mã kiểm thử cho Service & Controller."],
        ["Tính tiện dụng & Tương thích", "NFR-U01", "Khả năng tương thích trên các thiết bị và kích thước màn hình.", "Giao diện Responsive đạt chuẩn trên Desktop, Tablet, Mobile."],
        ["Tính tiện dụng & Tương thích", "NFR-U02", "Tính khả dụng và thời gian tải trang ban đầu (First Paint).", "Điểm Google Lighthouse Performance >= 85, FCP <= 1.5s."]
    ]
    tbl_nfr = doc.add_table(rows=len(nfr_data) + 1, cols=4)
    format_custom_table(tbl_nfr, [1.4, 0.9, 2.3, 1.9], nfr_headers, nfr_data)

    # 3.4 Sơ đồ Use Case và UML
    add_heading_2(doc, "3.4 Sơ đồ Use Case và các mô hình UML (Use Case & UML Diagrams)")
    
    add_heading_3(doc, "3.4.1 Sơ đồ Use Case tổng thể toàn hệ thống")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_2.png",
        "Hình 3.2",
        "Sơ đồ Use Case tổng thể toàn hệ thống JobMatch AI",
        "Sơ đồ Hình 3.2 mô tả bức tranh tổng thể các chức năng của hệ thống và sự tương tác của 3 tác nhân con người cùng tác nhân hệ thống AI. Quan hệ <<include>> biểu thị các tiến trình phân tích tự động bắt buộc được kích hoạt khi có sự kiện tải CV hoặc đăng tin JD; quan hệ <<triggers>> biểu thị hành động chuyển trạng thái của Nhà tuyển dụng sẽ kích hoạt ngay cơ chế khóa hồ sơ của Ứng viên.",
        width_inch=6.0
    )

    add_heading_3(doc, "3.4.2 Sơ đồ Use Case chi tiết các phân hệ người dùng")
    
    add_heading_4(doc, "A. Phân hệ Ứng viên (Candidate Portal)")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_3.png",
        "Hình 3.3",
        "Sơ đồ Use Case phân hệ Ứng viên (Candidate Portal)",
        "Phân hệ Ứng viên tập trung vào chuỗi giá trị: Chuẩn bị hồ sơ (tải CV với cơ chế chống trùng lặp), đánh giá cơ hội nghề nghiệp (xem Match Score và Career Coach Advice), ứng tuyển minh bạch (quản lý đổi CV và theo dõi trạng thái), và nâng cao kỹ năng (luyện Mock Interview và nhận báo cáo).",
        width_inch=6.0
    )

    add_heading_4(doc, "B. Phân hệ Nhà tuyển dụng (Recruiter Portal)")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_4.png",
        "Hình 3.4",
        "Sơ đồ Use Case phân hệ Nhà tuyển dụng (Recruiter Portal)",
        "Phân hệ Nhà tuyển dụng cung cấp đầy đủ công cụ để quản lý tin tuyển dụng theo phiên bản, tiếp nhận hồ sơ được xếp hạng tự động, sử dụng AI Bar Raiser Vetting để thẩm định ứng viên và điều phối trạng thái quy trình phỏng vấn.",
        width_inch=6.0
    )

    add_heading_4(doc, "C. Phân hệ Quản trị viên (Admin Portal)")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_5.png",
        "Hình 3.5",
        "Sơ đồ Use Case phân hệ Quản trị viên (Admin Portal)",
        "Phân hệ Quản trị viên đảm nhiệm các chức năng quản trị tài khoản, kiểm duyệt nội dung, giám sát vận hành hạ tầng phân tán và cấu hình hạn ngạch Token / Rate Limit.",
        width_inch=6.0
    )

    # 3.4.3 Bảng đặc tả Use Case chi tiết
    add_heading_3(doc, "3.4.3 Bảng đặc tả chi tiết các Use Case cốt lõi (Use Case Specifications)")
    add_body_p(doc, "Để làm cơ sở chuẩn xác cho việc thiết kế kiến trúc và viết mã nguồn, các Use Case quan trọng nhất được đặc tả chi tiết theo biểu mẫu chuẩn công nghệ phần mềm:")

    # Table 3.3: UC-01
    add_table_caption(doc, "Bảng 3.3", "Đặc tả chi tiết Use Case UC-01: Tải lên và Bóc tách CV Đa phiên bản")
    uc01_headers = ["Thuộc tính", "Nội dung mô tả chi tiết"]
    uc01_data = [
        ["Mã Use Case", "UC-01"],
        ["Tên Use Case", "Tải lên và Bóc tách CV Đa phiên bản (Upload & Parse Multi-CV)"],
        ["Tác nhân", "Ứng viên (Candidate), Hệ thống hỗ trợ: Python AI Service, Apache Kafka"],
        ["Mục đích", "Cho phép ứng viên tải lên một tệp CV dạng PDF để hệ thống trích xuất thông tin có cấu trúc và tính toán không gian vector ngữ nghĩa."],
        ["Điều kiện tiên quyết", "Ứng viên đã đăng nhập thành công với tài khoản có vai trò ROLE_CANDIDATE."],
        ["Điều kiện sau", "Tệp PDF được lưu an toàn; bản ghi cvs chuyển trạng thái PARSED; bảng cv_embeddings chứa vector 768 chiều."],
        ["Luồng sự kiện chính\n(Main Flow)", "1. Ứng viên truy cập trang 'Quản lý CV' và bấm nút 'Tải lên CV mới'.\n2. Ứng viên chọn tệp PDF từ thiết bị cá nhân và gửi yêu cầu.\n3. Backend Java tiếp nhận tệp, xác thực chữ ký nhị phân %PDF- và kiểm tra dung lượng <= 10 MB.\n4. Backend tính toán mã băm nhị phân SHA-256(file_bytes).\n5. Hệ thống kiểm tra mã băm: Tệp chưa từng tồn tại đối với ứng viên này.\n6. Backend đổi tên tệp thành UUIDv4.pdf, lưu trữ vào ổ đĩa bảo mật, tạo bản ghi cvs với trạng thái UPLOADED.\n7. Backend phát sự kiện CV_UPLOADED vào topic Kafka jobmatch.cv-events.\n8. AI Service tiêu thụ sự kiện, cập nhật trạng thái CV sang PARSING.\n9. AI Service dùng pypdf đọc văn bản, gửi cấu trúc yêu cầu tới Gemini Structured Outputs để trích xuất JSON kỹ năng, kinh nghiệm, học vấn.\n10. AI Service gọi text-embedding-004 sinh vector 768 chiều và lưu vào bảng cv_embeddings.\n11. AI Service cập nhật trạng thái CV thành PARSED và phát sự kiện hoàn tất.\n12. Màn hình ứng viên tự động làm mới, hiển thị bản xem trước thông tin CV đã bóc tách."],
        ["Luồng sự kiện phụ\n(Alternative Flows)", "5a. Cơ chế chống trùng lặp tầng 1 (Binary Hash Hit):\n- Nếu mã băm nhị phân đã tồn tại đối với ứng viên này, Backend bỏ qua các bước 6-11.\n- Tái sử dụng ngay dữ liệu bóc tách của bản ghi cũ, trả về kết quả trong vòng < 2 ms, tiết kiệm 100% token AI.\n9a. Cơ chế chống trùng lặp tầng 2 (Normalized Text Hash Hit):\n- Nếu tệp PDF khác metadata nhưng nội dung giống tệp cũ, AI Service phát hiện mã băm văn bản trùng lặp.\n- Bỏ qua bước gọi LLM bóc tách, tái sử dụng ngay bộ vector có sẵn trong cơ sở dữ liệu."],
        ["Luồng ngoại lệ\n(Exception Flows)", "3a. Tệp tin không hợp lệ: Tệp không đúng định dạng PDF hoặc dung lượng > 10 MB -> Backend lập tức từ chối và phản hồi lỗi HTTP 400 Bad Request.\n9b. Lỗi bóc tách AI: Tệp PDF dạng ảnh quét không có chữ hoặc Dịch vụ AI gặp sự cố timeout -> Hệ thống đánh dấu trạng thái FAILED, thông báo ứng viên thử lại hoặc tải tệp có văn bản rõ ràng."]
    ]
    tbl_uc01 = doc.add_table(rows=len(uc01_data) + 1, cols=2)
    format_custom_table(tbl_uc01, [1.8, 4.7], uc01_headers, uc01_data)

    # Table 3.4: UC-02
    add_table_caption(doc, "Bảng 3.4", "Đặc tả chi tiết Use Case UC-02: So khớp Thông minh Đa tầng (Two-Tier Matching)")
    uc02_headers = ["Thuộc tính", "Nội dung mô tả chi tiết"]
    uc02_data = [
        ["Mã Use Case", "UC-02"],
        ["Tên Use Case", "So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching)"],
        ["Tác nhân", "Ứng viên (Candidate), Nhà tuyển dụng (Recruiter), Dịch vụ AI"],
        ["Mục đích", "Đo lường độ tương thích giữa CV và JD với tốc độ mili-giây (Fast Match) và cung cấp phân tích sâu sắc theo hai góc nhìn độc lập (Deep Match B2C & B2B)."],
        ["Điều kiện tiên quyết", "CV đã ở trạng thái PARSED; Tin tuyển dụng JD đang ở trạng thái PUBLISHED."],
        ["Điều kiện sau", "Điểm số và dữ liệu phân tích được lưu trữ an toàn, phân tách hoàn toàn giữa hai góc nhìn B2C và B2B."],
        ["Luồng sự kiện chính\n(Main Flow)", "1. Thực thi Fast Match (Tầng 1):\n- Khi người dùng mở trang việc làm hoặc danh sách ứng viên, Backend truy vấn bảng cv_embeddings và job_embeddings.\n- PostgreSQL thực hiện phép tính khoảng cách Cosine trên chỉ mục HNSW theo trọng số Kỹ năng (50%), Kinh nghiệm (30%), Học vấn (20%).\n- Trả về điểm số tổng hợp Fast Match (0-100%) trong thời gian < 200 ms.\n2. Thực thi Deep Match (Tầng 2):\n- Nếu là Ứng viên: Bấm xem phân tích 'Career Coach'. Hệ thống áp dụng Fast Hint Token Pruning, đưa các sai lệch kỹ năng vào Gemini. AI giải thích điểm số, liệt kê danh sách kỹ năng còn thiếu (Skill Gap) và hướng dẫn cải thiện CV. Lưu kết quả vào candidate_job_insights.\n- Nếu là Nhà tuyển dụng: Bấm xem 'AI Bar Raiser Vetting'. Hệ thống gửi prompt thẩm định rủi ro. AI phân tích các điểm bất thường (Red Flags) và sinh bộ câu hỏi phỏng vấn kỹ thuật. Lưu kết quả vào recruiter_application_screenings."],
        ["Luồng ngoại lệ\n(Exception Flows)", "2a. Vi phạm phân quyền truy cập (Data Leakage Attempt): Ứng viên cố tình gọi API lấy dữ liệu bảng recruiter_application_screenings -> Spring Security chặn đứng và trả về lỗi HTTP 403 Forbidden.\n2b. Vượt hạn mức sử dụng (Rate Limit Exceeded): Người dùng yêu cầu Deep Match vượt quá số lượt quy định trong ngày -> Hệ thống từ chối và trả về HTTP 429 Too Many Requests."]
    ]
    tbl_uc02 = doc.add_table(rows=len(uc02_data) + 1, cols=2)
    format_custom_table(tbl_uc02, [1.8, 4.7], uc02_headers, uc02_data)

    # Table 3.5: UC-03
    add_table_caption(doc, "Bảng 3.5", "Đặc tả chi tiết Use Case UC-03: Nộp hồ sơ và Cơ chế Khóa trạng thái")
    uc03_headers = ["Thuộc tính", "Nội dung mô tả chi tiết"]
    uc03_data = [
        ["Mã Use Case", "UC-03"],
        ["Tên Use Case", "Nộp hồ sơ ứng tuyển và Cơ chế Khóa trạng thái (Status-Based Locking)"],
        ["Tác nhân", "Ứng viên (Candidate), Nhà tuyển dụng (Recruiter)"],
        ["Mục đích", "Quản lý quy trình ứng tuyển minh bạch và bảo đảm tính bất biến của hồ sơ khi Nhà tuyển dụng đã bắt đầu xét duyệt."],
        ["Điều kiện tiên quyết", "Ứng viên có ít nhất một bản CV hợp lệ (PARSED); Tin tuyển dụng đang ở trạng thái PUBLISHED."],
        ["Điều kiện sau", "Bản ghi applications được tạo với trạng thái APPLIED; Snapshot Fast Match được lưu; CV bị khóa khi trạng thái thay đổi."],
        ["Luồng sự kiện chính\n(Main Flow)", "1. Ứng viên mở trang chi tiết việc làm và chọn nút 'Ứng tuyển ngay'.\n2. Hệ thống hiển thị danh sách các phiên bản CV của ứng viên kèm điểm Fast Match gợi ý.\n3. Ứng viên chọn 1 bản CV và bấm xác nhận nộp.\n4. Backend kiểm tra: Đảm bảo ứng viên chưa từng nộp đơn vào vị trí này và tin tuyển dụng đang mở tiếp nhận.\n5. Backend tạo bản ghi applications với trạng thái APPLIED, cờ is_locked = false, chụp nhanh Snapshot Fast Match lưu vào application_matches.\n6. Backend phát sự kiện APPLICATION_CREATED vào Kafka để gửi thông báo cho Nhà tuyển dụng.\n7. Nhà tuyển dụng tiếp nhận hồ sơ trên giao diện quản lý, bấm mở hồ sơ và chuyển trạng thái sang SCREENING.\n8. Backend thực thi phương thức updateApplicationStatus, ghi nhận lịch sử trạng thái, đồng thời tự động cập nhật cờ khóa is_locked = true."],
        ["Luồng sự kiện phụ\n(Alternative Flows)", "3a. Cập nhật đổi CV khi đơn chưa bị khóa:\n- Khi đơn nộp vẫn ở trạng thái APPLIED và is_locked = false, ứng viên gửi yêu cầu đổi sang bản CV khác -> Backend chấp nhận yêu cầu, cập nhật cv_id mới và đánh dấu tính toán lại Snapshot."],
        ["Luồng ngoại lệ\n(Exception Flows)", "3b. Cố tình sửa đổi CV khi đơn đã bị khóa:\n- Khi đơn nộp đã chuyển sang SCREENING, SHORTLISTED, v.v. (is_locked = true), ứng viên gửi yêu cầu đổi CV -> Backend lập tức ngăn chặn và ném ngoại lệ ApplicationLockedException (mã HTTP 409 Conflict: 'Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV')."]
    ]
    tbl_uc03 = doc.add_table(rows=len(uc03_data) + 1, cols=2)
    format_custom_table(tbl_uc03, [1.8, 4.7], uc03_headers, uc03_data)

    # Table 3.6: UC-04
    add_table_caption(doc, "Bảng 3.6", "Đặc tả chi tiết Use Case UC-04: Giả lập Phỏng vấn Tương tác Thích ứng")
    uc04_headers = ["Thuộc tính", "Nội dung mô tả chi tiết"]
    uc04_data = [
        ["Mã Use Case", "UC-04"],
        ["Tên Use Case", "Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview)"],
        ["Tác nhân", "Ứng viên (Candidate), Trợ lý ảo Gemini AI"],
        ["Mục đích", "Cung cấp môi trường luyện tập phỏng vấn kỹ thuật thực tế với câu hỏi thích ứng theo điểm yếu và phản hồi tức thì."],
        ["Điều kiện tiên quyết", "Ứng viên đã đăng nhập và có CV ở trạng thái PARSED."],
        ["Điều kiện sau", "Phiên phỏng vấn hoàn tất; toàn bộ lịch sử hỏi đáp và báo cáo năng lực tổng hợp được lưu vào hệ thống."],
        ["Luồng sự kiện chính\n(Main Flow)", "1. Ứng viên chọn 1 bản CV và 1 tin tuyển dụng mục tiêu, bấm 'Bắt đầu phỏng vấn'.\n2. Hệ thống tổng hợp ngữ cảnh (CV + JD + Danh sách Skill Gap từ bước so khớp) và khởi tạo phiên hội thoại mới.\n3. AI đóng vai trò Người phỏng vấn kỹ thuật, đưa ra câu hỏi đầu tiên nhắm vào công nghệ mà ứng viên còn thiếu kinh nghiệm.\n4. Ứng viên nhập câu trả lời (hoặc trả lời qua giọng nói chuyển thành văn bản) và bấm gửi.\n5. AI phân tích câu trả lời, phản hồi ngay lập tức gồm: Điểm số lượt trả lời, điểm đạt, điểm thiếu sót và hướng dẫn trả lời theo mô hình STAR.\n6. AI sinh tiếp câu hỏi tiếp theo thích ứng với chất lượng câu trả lời trước.\n7. Lặp lại các bước 4-6 cho đến khi đủ số lượng câu hỏi quy định (từ 5 đến 7 câu).\n8. AI tổng hợp toàn bộ phiên phỏng vấn, xuất báo cáo điểm số tổng quan, biểu đồ kỹ năng và đề xuất kế hoạch ôn tập kỹ thuật."],
        ["Luồng ngoại lệ\n(Exception Flows)", "4a. Người dùng bỏ dở giữa chừng: Phiên phỏng vấn bị gián đoạn quá 30 phút -> Hệ thống tự động đóng phiên và lưu lại các câu hỏi đã trả lời dưới dạng bản nháp."]
    ]
    tbl_uc04 = doc.add_table(rows=len(uc04_data) + 1, cols=2)
    format_custom_table(tbl_uc04, [1.8, 4.7], uc04_headers, uc04_data)

    # 3.4.4 Sequence Diagram
    add_heading_3(doc, "3.4.4 Sơ đồ Tuần tự luồng Tải CV và Bóc tách AI qua Kafka")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_6.png",
        "Hình 3.6",
        "Sơ đồ Tuần tự luồng Tải CV, Chống trùng lặp và Bóc tách AI bất đồng bộ qua Kafka",
        "Sơ đồ Hình 3.6 thể hiện tính ưu việt của kiến trúc phân tán: Tầng Backend Java thực hiện kiểm tra mã băm nhị phân trước tiên; nếu trùng lặp thì phản hồi ngay trong dưới 2ms. Nếu tệp mới, tác vụ nặng được đẩy sang Apache Kafka để Python AI Service xử lý ngầm với Gemini, không gây nghẽn luồng xử lý web của ứng viên.",
        width_inch=6.0
    )

    # 3.4.5 Activity Diagrams
    add_heading_3(doc, "3.4.5 Sơ đồ Hoạt động mô tả luồng nghiệp vụ cốt lõi")
    
    add_heading_4(doc, "A. Sơ đồ Hoạt động: Quy trình So khớp Đa tầng (Two-Tier Matching Pipeline)")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_7.png",
        "Hình 3.7",
        "Sơ đồ Hoạt động quy trình So khớp Đa tầng (Two-Tier Matching Pipeline)",
        "Sơ đồ Hình 3.7 minh họa rõ nét cơ chế phân tách hai tầng: Tầng 1 (Fast Match) tính toán cực nhanh bằng toán học vector để xếp hạng; Tầng 2 (Deep Match) áp dụng kỹ thuật cắt giảm token và phân nhánh độc lập thành hai luồng dữ liệu riêng biệt nhằm bảo đảm nguyên tắc cô lập dữ liệu (Zero Data Leakage).",
        width_inch=5.8
    )

    add_heading_4(doc, "B. Sơ đồ Hoạt động: Luồng Quản lý Đơn ứng tuyển và Cơ chế Khóa trạng thái")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_8.png",
        "Hình 3.8",
        "Sơ đồ Hoạt động luồng Nộp hồ sơ và Cơ chế Khóa trạng thái bất biến (Status-Based Locking)",
        "Sơ đồ Hình 3.8 mô tả quá trình nộp đơn và cơ chế khóa bất biến. Khi đơn ở trạng thái ban đầu (APPLIED), ứng viên vẫn có quyền cập nhật file CV. Tuy nhiên, ngay khi Nhà tuyển dụng chuyển trạng thái sang SCREENING hoặc SHORTLISTED, hệ thống tự động kích hoạt cờ khóa is_locked = true và ném ngoại lệ ApplicationLockedException (HTTP 409 Conflict) nếu có bất kỳ nỗ lực thay đổi CV nào sau đó.",
        width_inch=5.8
    )

    # 3.4.6 State Machine Diagrams
    add_heading_3(doc, "3.4.6 Sơ đồ Máy trạng thái (State Machine Diagrams)")
    
    add_heading_4(doc, "A. Vòng đời Tin tuyển dụng (Job Lifecycle)")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_9.png",
        "Hình 3.9",
        "Sơ đồ Máy trạng thái Vòng đời Tin tuyển dụng (Job Lifecycle)",
        "Sơ đồ Hình 3.9 thể hiện các trạng thái của tin tuyển dụng: Bắt đầu từ DRAFT (Soạn thảo), chuyển sang PUBLISHED (Công khai nhận hồ sơ), có thể tạm dừng nhận đơn với CLOSED hoặc đưa vào kho lưu trữ với ARCHIVED. Mỗi khi tin tuyển dụng PUBLISHED có sự thay đổi tiêu chuẩn, hệ thống tự động tăng phiên bản jobs.version.",
        width_inch=5.8
    )

    add_heading_4(doc, "B. Vòng đời Đơn ứng tuyển (Application Lifecycle) và Ranh giới Khóa dữ liệu")
    add_image_with_caption(
        doc,
        "docs/diagrams/hinh_3_10.png",
        "Hình 3.10",
        "Sơ đồ Máy trạng thái Vòng đời Đơn nộp và Ranh giới Khóa dữ liệu",
        "Sơ đồ Hình 3.10 phản ánh chính xác máy trạng thái được cài đặt trong phương thức isValidTransition tại ApplicationService.java. Hồ sơ bắt đầu ở trạng thái APPLIED (cho phép sửa CV). Khi chuyển sang SCREENING, SHORTLISTED, INTERVIEW hoặc ACCEPTED, hồ sơ bước vào vùng khóa bất biến (Cấm sửa đổi CV). Ứng viên có thể bị từ chối (REJECTED) từ bất kỳ bước nào trong quy trình.",
        width_inch=5.8
    )

    # 3.5 Yêu cầu đặc thù AI
    add_heading_2(doc, "3.5 Các yêu cầu đặc thù của hệ thống Trí tuệ Nhân tạo (AI-Specific Requirements)")
    
    add_heading_3(doc, "3.5.1 Tính công bằng và Loại bỏ Định kiến (AI Fairness & Anti-Bias)")
    add_body_p(doc, "Trước khi đưa thông tin ứng viên vào mô hình ngôn ngữ lớn để tính điểm hoặc thẩm định, hệ thống tự động lọc bỏ các thuộc tính nhân thân: Ảnh thẻ, giới tính, tôn giáo, dân tộc, quê quán và tình trạng hôn nhân. Điểm số và đánh giá bắt buộc phải thuần túy dựa trên các dữ kiện năng lực thực tế: Kỹ năng chuyên môn, kinh nghiệm dự án, số năm làm việc thực tế và bằng cấp chứng chỉ.", bold_prefix="1. Loại bỏ dữ liệu nhân thân nhạy cảm (De-biasing Input Processing): ")
    add_body_p(doc, "Tuyệt đối không đưa ra kết quả dưới dạng con số 'hộp đen' bí ẩn. Mọi kết quả so khớp đều phải đi kèm bảng giải thích minh bạch: Chỉ rõ vì sao đạt điểm cao, vì sao bị trừ điểm, thiếu chứng chỉ hay thiếu công nghệ bắt buộc nào so với JD.", bold_prefix="2. Khả năng giải thích của mô hình (Explainable AI - XAI): ")

    add_heading_3(doc, "3.5.2 Nguyên tắc 'Con người giữ quyền quyết định' (Human-in-the-Loop)")
    add_body_p(doc, "Hệ thống AI tuyệt đối không tự ý gửi thư từ chối (Auto-Reject) hoặc tự động tuyển dụng ứng viên mà không có sự phê duyệt của con người. Điểm tương thích và danh sách Red Flags chỉ là thông tin hỗ trợ giúp Nhà tuyển dụng tiết kiệm thời gian đọc CV; quyền quyết định chuyển trạng thái đơn nộp hoàn toàn thuộc về chuyên viên nhân sự.", bold_prefix="AI đóng vai trò Tham mưu, không ra quyết định thay: ")

    add_heading_3(doc, "3.5.3 Quản trị chi phí Token và Tối ưu hóa hiệu năng LLM (Token Budget & Optimization)")
    add_body_p(doc, "Không đưa toàn bộ văn bản thô dài hàng ngàn từ của CV và JD vào mô hình LLM. Tận dụng kết quả từ Tầng 1 (Fast Match Vector Cosine) để khoanh vùng trước các lỗ hổng kỹ năng, chỉ gửi phần tóm tắt sai lệch này vào prompt của Gemini. Nhờ đó, một lượt phân tích Deep Match giảm từ ~4.000 tokens xuống chỉ còn ~800 - 1.000 tokens (tiết kiệm hơn 70% chi phí API).", bold_prefix="1. Kỹ thuật cắt tỉa token thông minh (Fast Hint Token Pruning): ")
    add_body_p(doc, "Áp dụng thuật toán giới hạn tần suất tại API Gateway: Mỗi tài khoản ứng viên chỉ được kích hoạt tối đa 5 lượt Deep Match/ngày và 3 lượt Mock Interview/ngày, ngăn chặn hành vi spam làm cạn kiệt ngân sách đám mây.", bold_prefix="2. Kiểm soát lưu lượng và Hạn ngạch (Rate Limiting & Quota Management): ")

    # 3.6 Ma trận truy vết yêu cầu
    add_heading_2(doc, "3.6 Ma trận truy vết yêu cầu (Requirements Traceability Matrix - RTM)")
    add_body_p(doc, "Bảng ma trận truy vết thể hiện sự liên kết chặt chẽ giữa Nhu cầu người dùng -> Yêu cầu chức năng -> Use Case -> Module kiến trúc -> Phương pháp kiểm thử:")

    add_table_caption(doc, "Bảng 3.7", "Ma trận Truy vết Yêu cầu phần mềm (Requirements Traceability Matrix - RTM)")
    rtm_headers = ["Nhu cầu Stakeholder", "Mã Story", "Mã FR", "Mã UC", "Module kiến trúc đảm nhiệm", "Phương pháp kiểm thử"]
    rtm_data = [
        ["Đăng ký, đăng nhập và bảo mật tài khoản", "US-01, US-09", "FR-M01", "UC-01", "auth-service, Spring Security, JWT Filter", "Unit Test, Integration Test API Auth"],
        ["Tải CV PDF, chống trùng lặp và bóc tách", "US-01, US-02", "FR-M02", "UC-01", "candidate-service, Python AI Service, Kafka", "Mock MultipartFile Test, Deduplication Test"],
        ["Soạn thảo, đăng tin JD và quản lý phiên bản", "US-06", "FR-M03", "UC-08", "recruitment-service, PostgreSQL pgvector", "CRUD Job Test, Version Increment Test"],
        ["So khớp nhanh bằng Vector Cosine trên pgvector", "US-03, US-07", "FR-M04", "UC-02", "PostgreSQL pgvector, HNSW Index", "Cosine Similarity Math Test, Load Test"],
        ["Thẩm định chuyên sâu (Career Coach & Vetting)", "US-03, US-08", "FR-M04", "UC-02", "Python FastAPI, Gemini API, Pruning Engine", "Prompt Output Schema Test, Zero Leakage Test"],
        ["Gợi ý việc làm cá nhân hóa thời gian thực", "US-03", "FR-M05", "UC-04", "PostgreSQL pgvector, Spring Batch Cron", "Recommender Accuracy Test, Latency Test"],
        ["Nộp đơn ứng tuyển và khóa bất biến trạng thái", "US-05", "FR-M06", "UC-03", "application-service, JPA Status Lock", "ApplicationLockedException Test, State Test"],
        ["Giả lập phỏng vấn kỹ thuật tương tác thích ứng", "US-04", "FR-M07", "UC-04", "Python FastAPI, Gemini Conversational State", "Turn-by-turn Dialogue Test, STAR Schema Test"],
        ["Giám sát hàng đợi sự kiện và kiểm soát hạn ngạch", "US-09", "FR-M08", "UC-15", "Apache Kafka, Resilience4j RateLimiter", "Rate Limiting Test, Kafka Consumer Lag Test"]
    ]
    tbl_rtm = doc.add_table(rows=len(rtm_data) + 1, cols=6)
    format_custom_table(tbl_rtm, [1.4, 0.8, 0.7, 0.6, 1.6, 1.4], rtm_headers, rtm_data)

    # 3.7 Tổng kết chương 3
    add_heading_2(doc, "TỔNG KẾT CHƯƠNG 3")
    add_body_p(doc, "Chương 3 đã hoàn thành toàn diện việc khảo sát, phân tích và mô hình hóa chi tiết các yêu cầu của hệ thống JobMatch AI:")
    add_body_p(doc, "Làm rõ các nhóm người dùng: Phân tích sâu sắc vai trò, nỗi đau thực tế và kỳ vọng nghiệp vụ của 3 nhóm tác nhân chính: Ứng viên (B2C), Nhà tuyển dụng (B2B) và Quản trị viên hệ thống (Admin), cùng tác nhân tự động AI Engine.", bold_prefix="1. ", bullet=True)
    add_body_p(doc, "Cụ thể hóa 8 phân hệ chức năng (FR-M01 đến FR-M08): Bám sát 100% mã nguồn thực tế của dự án, bao gồm: Quản lý CV đa phiên bản với cơ chế chống trùng lặp 2 tầng, thuật toán so khớp 2 tầng (Fast Match + Dual Deep Match), cơ chế khóa trạng thái đơn nộp bất biến (Status-Based Locking), và giả lập phỏng vấn thích ứng.", bold_prefix="2. ", bullet=True)
    add_body_p(doc, "Xác lập hệ thống chỉ tiêu phi chức năng định lượng: Đặt ra các tiêu chuẩn kỹ thuật khắt khe về thời gian đáp ứng (< 2 ms cho Deduplication, < 500 ms cho API, < 200 ms cho pgvector), bảo mật Zero Data Leakage giữa Ứng viên và Doanh nghiệp, và khả năng mở rộng với Kafka và pgvector.", bold_prefix="3. ", bullet=True)
    add_body_p(doc, "Mô hình hóa trực quan và mạch lạc bằng hệ thống biểu đồ chuẩn UML: Xây dựng đầy đủ sơ đồ Stakeholder, sơ đồ Use Case tổng thể và chi tiết từng phân hệ, sơ đồ Tuần tự (Sequence), sơ đồ Hoạt động (Activity) và sơ đồ Máy trạng thái (State Machine) kèm theo văn bản đặc tả chi tiết cho từng sơ đồ.", bold_prefix="4. ", bullet=True)
    add_body_p(doc, "Đảm bảo các nguyên tắc đạo đức và tối ưu hóa chi phí AI: Đưa ra các giải pháp cụ thể về khử định kiến nhân thân (De-biasing), nguyên tắc con người giữ quyền quyết định (Human-in-the-loop), giải thích được (XAI), và kỹ thuật cắt tỉa token (Fast Hint Token Pruning) giúp tiết kiệm hơn 70% chi phí API.", bold_prefix="5. ", bullet=True)
    add_body_p(doc, "Xây dựng Ma trận truy vết yêu cầu (RTM): Đảm bảo mọi nhu cầu của người dùng đều được hiện thực hóa bằng các module chức năng cụ thể và có phương án kiểm thử nghiệm thu rõ ràng.", bold_prefix="6. ", bullet=True)
    add_body_p(doc, "Toàn bộ các phân tích yêu cầu trong chương này là cơ sở kỹ thuật trực tiếp để định hình Thiết kế Kiến trúc (Chương 4), Triển khai Cài đặt Kiểm thử (Chương 5) và Đánh giá Nghiệm thu (Chương 6) trong các phần tiếp theo của đề tài.")

def main():
    # 1. Build standalone CHUONG_3_PHAN_TICH_YEU_CAU.docx
    doc = docx.Document()
    
    # Page Setup: A4, 2cm margins
    section = doc.sections[0]
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.79)
    section.bottom_margin = Inches(0.79)
    section.left_margin = Inches(0.98) # ~2.5cm
    section.right_margin = Inches(0.79) # ~2.0cm
    
    build_full_chapter_3(doc)
    
    script_dir = os.path.dirname(os.path.abspath(__file__))
    docs_dir = os.path.dirname(script_dir)
    out_docs_path = os.path.join(docs_dir, "CHUONG_3_PHAN_TICH_YEU_CAU.docx")
    
    doc.save(out_docs_path)
    print(f"Saved standalone docx to {out_docs_path}")

if __name__ == '__main__':
    main()
