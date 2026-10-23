export interface SubcategoryGroup {
  title: string;
  items: string[];
}

export interface CategoryDetailData {
  hotTags: string[];
  groups: SubcategoryGroup[];
}

export const CATEGORY_DETAILS: Record<string, CategoryDetailData> = {
  // 1. Kinh doanh / Bán hàng
  "Kinh doanh": {
    hotTags: [
      "Nhân viên kinh doanh",
      "Nhân viên bán hàng",
      "Nhân viên tư vấn",
      "Telesales",
      "Sales Admin",
      "Tư vấn tuyển sinh",
      "Sales Online",
    ],
    groups: [
      {
        title: "Sales Xuất nhập khẩu/Logistics",
        items: [
          "Sales Logistics",
          "Kinh doanh chuyển phát nhanh",
          "Sales Xuất nhập khẩu/Logistics khác",
        ],
      },
      {
        title: "Sales Bất động sản",
        items: [
          "Sales bất động sản/Môi giới bất động sản",
          "Sales Bất động sản khác",
        ],
      },
      {
        title: "Sales Xây dựng",
        items: [
          "Kinh doanh thiết bị/vật liệu xây dựng",
          "Kinh doanh nội thất",
        ],
      },
      {
        title: "Sales Dịch vụ & FMCG",
        items: [
          "Quản lý kinh doanh khu vực",
          "Trình dược viên",
          "Giám sát bán hàng (SS)",
          "Sales FMCG / Bán lẻ",
        ],
      },
    ],
  },

  // 2. Marketing / PR / Quảng cáo
  Marketing: {
    hotTags: [
      "Digital Marketing",
      "Content Creator",
      "SEO Specialist",
      "Marketing Executive",
      "Performance Marketing",
      "Social Media",
      "Brand Marketing",
    ],
    groups: [
      {
        title: "Digital & Performance",
        items: [
          "Chạy Ads (Facebook/Google/TikTok)",
          "Chuyên viên SEO",
          "Growth Marketing",
          "Email Marketing",
          "Performance Executive",
        ],
      },
      {
        title: "Content & Sáng tạo",
        items: [
          "Content Marketing",
          "Biên kịch Video / TikToker",
          "Copywriter",
          "Quản lý Fanpage / Community",
        ],
      },
      {
        title: "PR & Truyền thông",
        items: [
          "Chuyên viên PR / Báo chí",
          "Event Specialist",
          "Brand Manager",
          "Quản lý KOL / Influencer",
        ],
      },
    ],
  },

  // 3. Chăm sóc khách hàng
  "Chăm sóc khách hàng": {
    hotTags: [
      "Chăm sóc khách hàng",
      "Nhân viên trực tổng đài",
      "Customer Support (CS)",
      "Trực page / Chatbot",
      "Quản lý dịch vụ khách hàng",
      "Xử lý khiếu nại",
    ],
    groups: [
      {
        title: "Dịch vụ khách hàng",
        items: [
          "Chuyên viên CSKH",
          "Trực Fanpage / Sàn TMĐT",
          "Tiếp đón khách hàng",
          "Dịch vụ sau bán hàng",
          "Hỗ trợ kỹ thuật cấp 1",
        ],
      },
      {
        title: "Call Center / Contact Center",
        items: [
          "Điện thoại viên Inbound",
          "Telesales Outbound",
          "Giám sát chất lượng cuộc gọi (QA Call Center)",
          "Trưởng nhóm Call Center",
        ],
      },
    ],
  },

  // 4. Nhân sự / Hành chính / Pháp chế
  "Nhân sự": {
    hotTags: [
      "Tuyển dụng (Recruiter)",
      "C&B (Lương & Phúc lợi)",
      "Nhân sự tổng hợp",
      "Hành chính nhân sự",
      "Trợ lý / Thư ký",
      "Chuyên viên Pháp chế",
    ],
    groups: [
      {
        title: "Quản trị Nhân sự",
        items: [
          "HR Specialist",
          "Chuyên viên Tuyển dụng",
          "Chuyên viên C&B",
          "Đào tạo & Phát triển (L&D)",
          "HR Business Partner (HRBP)",
        ],
      },
      {
        title: "Hành chính & Văn phòng",
        items: [
          "Lễ tân văn phòng",
          "Nhân viên hành chính",
          "Quản lý văn thư / Tài liệu",
          "Thư ký ban giám đốc",
          "Quản lý tài sản & Cơ sở vật chất",
        ],
      },
    ],
  },

  // 5. Công nghệ Thông tin
  "Công nghệ thông tin": {
    hotTags: [
      "Software Tester",
      "Data Engineer",
      "IT Helpdesk",
      "IT Comtor",
      "PHP",
      "React.js",
      "Node.js",
      ".NET",
      "Java",
      "Flutter",
      "Python",
      "Unity Developer",
    ],
    groups: [
      {
        title: "Software Engineering",
        items: [
          "Software Engineer",
          "Backend Developer",
          "Frontend Developer",
          "Mobile Developer",
          "Fullstack Developer",
          "Blockchain Engineer",
        ],
      },
      {
        title: "Software Testing",
        items: [
          "Software Tester (Automation & Manual)",
          "Automation Tester",
          "Manual Tester",
          "Game Tester",
          "QA Engineer",
        ],
      },
      {
        title: "Hạ tầng & Dữ liệu",
        items: [
          "DevOps Engineer",
          "Cloud Engineer (AWS/Azure)",
          "Data Analyst / Data Scientist",
          "Quản trị CSDL (DBA)",
          "An toàn thông tin (Security)",
        ],
      },
    ],
  },

  // 6. Lao động phổ thông
  "Lao động phổ thông": {
    hotTags: [
      "Nhân viên giao hàng",
      "Nhân viên phụ kho",
      "Tài xế lái xe",
      "Công nhân sản xuất",
      "Nhân viên đóng gói",
      "Bảo vệ",
      "Phụ bếp / Tạp vụ",
    ],
    groups: [
      {
        title: "Vận tải & Giao nhận",
        items: [
          "Tài xế B2 / C",
          "Giao hàng xe máy (Shipper)",
          "Điều phối đội xe",
          "Phụ xe tải",
        ],
      },
      {
        title: "Kho bãi & Sản xuất",
        items: [
          "Đóng hàng / Dán tem",
          "Bốc xếp hàng hóa",
          "Vận hành máy cơ bản",
          "Lắp ráp linh kiện",
          "Kiểm hàng thành phẩm",
        ],
      },
    ],
  },

  // 7. Kế toán / Kiểm toán
  "Kế toán": {
    hotTags: [
      "Kế toán tổng hợp",
      "Kế toán nội bộ",
      "Kế toán thuế",
      "Kế toán trưởng",
      "Kế toán kho",
      "Kiểm toán viên",
    ],
    groups: [
      {
        title: "Kế toán doanh nghiệp",
        items: [
          "Kế toán thanh toán",
          "Kế toán công nợ",
          "Kế toán tiền lương",
          "Kế toán chi phí / Giá thành",
        ],
      },
      {
        title: "Kiểm toán & Tư vấn thuế",
        items: [
          "Kiểm toán độc lập",
          "Kiểm toán nội bộ",
          "Tư vấn quyết toán thuế",
          "Kiểm toán hệ thống",
        ],
      },
    ],
  },

  // 8. Tài chính / Ngân hàng / Fintech
  "Tài chính": {
    hotTags: [
      "Chuyên viên tín dụng",
      "Quản lý khách hàng VIP",
      "Giao dịch viên",
      "Phân tích tài chính",
      "Thẩm định rủi ro",
      "Môi giới chứng khoán",
    ],
    groups: [
      {
        title: "Ngân hàng thương mại",
        items: [
          "Quan hệ khách hàng DN (RM)",
          "Thanh toán quốc tế",
          "Kiểm soát viên giao dịch",
          "Phát triển sản phẩm thẻ",
        ],
      },
      {
        title: "Đầu tư & Fintech",
        items: [
          "Chuyên viên tư vấn đầu tư",
          "Quản lý danh mục đầu tư",
          "Phân tích chứng khoán",
          "Chuyên viên ví điện tử / Payments",
        ],
      },
    ],
  },

  // 9. Thiết kế / Sáng tạo nghệ thuật
  "Thiết kế": {
    hotTags: [
      "UI/UX Designer",
      "Graphic Designer",
      "3D Artist",
      "Video Editor",
      "Thiết kế nội thất",
      "2D Game Artist",
    ],
    groups: [
      {
        title: "Digital & Product Design",
        items: [
          "Product Designer",
          "Web Designer",
          "Thiết kế Banner / Ads",
          "Thiết kế bao bì / Packaging",
        ],
      },
      {
        title: "Media & Không gian",
        items: [
          "Dựng phim Premiere / After Effects",
          "Modeling 3D Maya / Blender",
          "Thiết kế nội thất biệt thự / căn hộ",
          "Họa viên kiến trúc 3ds Max",
        ],
      },
    ],
  },

  // 10. Giáo dục / Đào tạo / Giảng dạy
  "Giáo dục": {
    hotTags: [
      "Giáo viên Tiếng Anh (IELTS)",
      "Giáo viên mầm non",
      "Giảng viên đại học",
      "Gia sư trực tuyến",
      "Trợ giảng (TA)",
      "Chuyên viên đào tạo nội bộ",
    ],
    groups: [
      {
        title: "Giảng dạy ngoại ngữ",
        items: [
          "Giáo viên IELTS / TOEIC",
          "Giáo viên Tiếng Trung",
          "Giáo viên Tiếng Nhật",
          "Giáo viên Tiếng Hàn",
        ],
      },
      {
        title: "Học thuật & Đào tạo",
        items: [
          "Academic Coordinator",
          "Biên soạn giáo trình",
          "Cố vấn học tập",
          "Chuyên viên L&D doanh nghiệp",
        ],
      },
    ],
  },

  // 11. Y tế / Dược phẩm / Y khoa
  "Y tế": {
    hotTags: [
      "Trình dược viên ETC/OTC",
      "Dược sĩ nhà thuốc",
      "Bác sĩ đa khoa",
      "Điều dưỡng viên",
      "Kỹ thuật viên xét nghiệm",
      "Quản lý sản phẩm dược (PM)",
    ],
    groups: [
      {
        title: "Dược phẩm & TBYT",
        items: [
          "Đại diện bán hàng TBYT",
          "Đăng ký thuốc (RA Specialist)",
          "Nghiên cứu lâm sàng (CRA)",
        ],
      },
      {
        title: "Khám chữa bệnh & Thẩm mỹ",
        items: [
          "Bác sĩ chuyên khoa",
          "Kỹ thuật viên Spa / Da liễu",
          "Nha sĩ / Phụ tá nha khoa",
          "Kỹ thuật viên hình ảnh y học",
        ],
      },
    ],
  },

  // 12. Xây dựng / Kiến trúc
  "Xây dựng": {
    hotTags: [
      "Kỹ sư xây dựng dân dụng",
      "Kiến trúc sư thiết kế",
      "Kỹ sư giám sát",
      "Chỉ huy trưởng",
      "Kỹ sư QS (Dự toán)",
      "Họa viên kiến trúc",
    ],
    groups: [
      {
        title: "Thi công & Giám sát",
        items: [
          "Kỹ sư kết cấu",
          "Giám sát MEP (Cơ điện)",
          "An toàn lao động (HSE)",
          "Kỹ sư trắc địa",
        ],
      },
      {
        title: "Thiết kế & Quy hoạch",
        items: [
          "Kiến trúc sư cảnh quan",
          "Thiết kế kết cấu bê tông / thép",
          "Thiết kế MEP công trình",
        ],
      },
    ],
  },

  // 13. Xuất nhập khẩu / Logistics
  Logistics: {
    hotTags: [
      "Nhân viên xuất nhập khẩu",
      "Chứng từ (Docs)",
      "Sales Logistics / Forwarder",
      "Khai báo hải quan",
      "Chuyên viên mua hàng (Purchasing)",
    ],
    groups: [
      {
        title: "Vận tải quốc tế & Cảng",
        items: [
          "Điều phối vận tải biển / hàng không",
          "Hiện trường cảng (Ops)",
          "Quản lý hãng tàu / Đại lý",
        ],
      },
      {
        title: "Mua hàng & Cung ứng",
        items: [
          "Sourcing Specialist",
          "Procurement Executive",
          "Theo dõi đơn hàng (Merchandiser)",
        ],
      },
    ],
  },

  // 14. Sản xuất / Vận hành chuỗi
  "Sản xuất": {
    hotTags: [
      "Quản đốc phân xưởng",
      "Kỹ sư QC / QA",
      "Kỹ sư cơ khí chế tạo",
      "Kỹ sư điện - điện tử",
      "Kỹ sư Lean / Kaizen",
    ],
    groups: [
      {
        title: "Kỹ thuật nhà máy",
        items: [
          "Bảo trì thiết bị (Maintenance)",
          "Kỹ sư tự động hóa (PLC)",
          "Kỹ sư khuôn mẫu",
        ],
      },
      {
        title: "Quản lý sản xuất",
        items: [
          "Kế hoạch sản xuất (PPC)",
          "Quản lý ca sản xuất",
          "An toàn vệ sinh lao động",
        ],
      },
    ],
  },

  // 15. Khách sạn / Nhà hàng / Du lịch
  "Khách sạn": {
    hotTags: [
      "Quản lý nhà hàng",
      "Bếp trưởng / Đầu bếp",
      "Lễ tân khách sạn",
      "Phục vụ bàn",
      "Hướng dẫn viên du lịch",
      "Bartender / Barista",
    ],
    groups: [
      {
        title: "F&B & Ẩm thực",
        items: [
          "Giám sát ca F&B",
          "Đầu bếp Á / Âu",
          "Nhân viên làm bánh",
          "Thu ngân nhà hàng",
        ],
      },
      {
        title: "Lưu trú & Lữ hành",
        items: [
          "Điều hành tour du lịch",
          "Sales Tour nội địa / Quốc tế",
          "Quản lý buồng phòng (Housekeeping)",
        ],
      },
    ],
  },

  // 16. Bất động sản / Nhà đất
  "Bất động sản": {
    hotTags: [
      "Môi giới nhà phố",
      "Sales dự án căn hộ",
      "Quản lý sàn giao dịch",
      "Thẩm định giá BĐS",
      "Vận hành tòa nhà",
    ],
    groups: [
      {
        title: "Môi giới & Phát triển",
        items: [
          "Bán hàng biệt thự nghỉ dưỡng",
          "Thuê & cho thuê mặt bằng",
          "Môi giới đất nền",
        ],
      },
      {
        title: "Vận hành & Pháp lý",
        items: [
          "Trưởng ban quản lý chung cư",
          "Pháp lý dự án BĐS",
          "Kỹ thuật tòa nhà",
        ],
      },
    ],
  },

  // 17. Bán lẻ / FMCG
  "Bán lẻ": {
    hotTags: [
      "Quản lý cửa hàng (Store Manager)",
      "Cửa hàng trưởng",
      "Giám sát bán hàng MT/GT",
      "Thu ngân bán lẻ",
      "Trade Marketing",
    ],
    groups: [
      {
        title: "Vận hành bán lẻ",
        items: [
          "Trợ lý cửa hàng",
          "Nhân viên tư vấn thời trang",
          "Tư vấn mỹ phẩm / làm đẹp",
        ],
      },
      {
        title: "Phân phối FMCG",
        items: [
          "Sales Rep kênh đại lý",
          "Quản lý nhà phân phối (ASM)",
          "Trưng bày hàng hóa (Visual Merchandiser)",
        ],
      },
    ],
  },

  // 18. Pháp chế / Luật doanh nghiệp
  "Pháp chế": {
    hotTags: [
      "Pháp chế doanh nghiệp",
      "Luật sư tư vấn đầu tư / M&A",
      "Tuân thủ (Compliance)",
      "Trợ lý luật sư",
      "Pháp lý lao động",
    ],
    groups: [
      {
        title: "Tư vấn pháp lý doanh nghiệp",
        items: [
          "Rà soát hợp đồng kinh tế",
          "Sở hữu trí tuệ & Bản quyền",
          "Thủ tục cấp phép kinh doanh",
        ],
      },
      {
        title: "Tranh chấp & Thủ tục",
        items: [
          "Đại diện theo ủy quyền",
          "Giải quyết tranh chấp hợp đồng",
          "Thủ tục đất đai / Đầu tư",
        ],
      },
    ],
  },

  // 19. Quản lý / Điều hành cấp cao
  "Quản lý": {
    hotTags: [
      "Tổng giám đốc (CEO)",
      "Giám đốc vận hành (COO)",
      "Giám đốc tài chính (CFO)",
      "Giám đốc công nghệ (CTO)",
      "Giám đốc kinh doanh (CCO)",
    ],
    groups: [
      {
        title: "Ban điều hành (C-Level)",
        items: [
          "Giám đốc chi nhánh",
          "Phó tổng giám đốc",
          "Giám đốc nhà máy",
        ],
      },
      {
        title: "Quản lý chiến lược",
        items: [
          "Giám đốc phát triển kinh doanh",
          "Trưởng ban chiến lược PMO",
          "Quản lý vùng / Khu vực",
        ],
      },
    ],
  },

  // 20. Kho bãi / Chuỗi cung ứng
  "Chuỗi cung ứng": {
    hotTags: [
      "Quản lý kho (Warehouse Manager)",
      "Thủ kho",
      "Hoạch định chuỗi cung ứng",
      "Điều phối vận tải",
      "Vận hành Fulfillment",
    ],
    groups: [
      {
        title: "Quản trị kho vận",
        items: [
          "Kiểm kê hàng tồn kho",
          "Lái xe nâng (Forklift)",
          "Giám sát ca kho E-commerce",
        ],
      },
      {
        title: "Chuỗi cung ứng toàn diện",
        items: [
          "Demand / Supply Planner",
          "Tối ưu chi phí logistics",
          "Quản lý tồn kho đa kênh",
        ],
      },
    ],
  },

  // 21. Nông nghiệp / Công nghệ sinh học
  "Nông nghiệp": {
    hotTags: [
      "Kỹ sư nông nghiệp CNC",
      "Bác sĩ thú y",
      "Kỹ sư thủy sản",
      "Chuyên viên vi sinh",
      "Kỹ sư công nghệ thực phẩm",
    ],
    groups: [
      {
        title: "Trang trại & Chăn nuôi",
        items: [
          "Quản lý trang trại chăn nuôi",
          "Kỹ sư giống cây trồng",
          "Tư vấn dinh dưỡng vật nuôi",
        ],
      },
      {
        title: "Chế biến & Chất lượng",
        items: [
          "Kiểm tra chất lượng HACCP",
          "Nghiên cứu phát triển R&D thực phẩm",
          "Kỹ thuật sau thu hoạch",
        ],
      },
    ],
  },

  // 22. Báo chí / Truyền thông
  "Truyền thông": {
    hotTags: [
      "Nhà báo / Phóng viên",
      "Biên tập viên",
      "MC / Dẫn chương trình",
      "Quay phim / Đạo diễn",
      "Truyền thông nội bộ",
    ],
    groups: [
      {
        title: "Báo chí & Đa phương tiện",
        items: [
          "Biên tập viên truyền hình",
          "Phóng viên điều tra / tin tức",
          "Sản xuất Podcast / Radio",
        ],
      },
      {
        title: "Truyền thông doanh nghiệp",
        items: [
          "Internal Communication",
          "Quản trị quan hệ báo chí",
          "Tổ chức sự kiện văn hóa nội bộ",
        ],
      },
    ],
  },

  // 23. Viễn thông / Phần cứng
  "Viễn thông": {
    hotTags: [
      "Kỹ sư viễn thông",
      "Kỹ sư mạng (CCNA/CCNP)",
      "Thiết kế vi mạch (IC)",
      "Bảo trì trạm BTS",
      "Kỹ sư Firmware",
    ],
    groups: [
      {
        title: "Hạ tầng mạng & Tổng đài",
        items: [
          "Quản trị mạng doanh nghiệp",
          "Kỹ sư truyền dẫn cáp quang",
          "Kỹ sư hệ thống 5G / Viễn thông",
        ],
      },
      {
        title: "Điện tử & Vi mạch",
        items: [
          "Thiết kế phần cứng PCB",
          "Kỹ sư nhúng Embedded C/C++",
          "Kiểm thử chip bán dẫn",
        ],
      },
    ],
  },

  // 24. Khác / Đa ngành
  "Khác": {
    hotTags: [
      "Thực tập sinh đa ngành",
      "Cộng tác viên part-time",
      "Biên phiên dịch viên",
      "Huấn luyện viên thể hình",
      "Nghiên cứu thị trường",
    ],
    groups: [
      {
        title: "Dịch vụ & Đời sống",
        items: [
          "Pha chế Barista / Bartender",
          "Huấn luyện viên Yoga / Fitness",
          "Cố vấn phong thủy / Nghệ thuật",
        ],
      },
      {
        title: "Chuyên môn đặc thù",
        items: [
          "Biên dịch tiếng hiếm",
          "Tư vấn định cư / Du học",
          "Khảo sát thị trường độc lập",
        ],
      },
    ],
  },

  // 25. Việc làm Tiếng Nhật (N1, N2, N3)
  "Tiếng Nhật": {
    hotTags: [
      "Biên phiên dịch tiếng Nhật",
      "IT Comtor tiếng Nhật",
      "Kỹ sư cầu nối (BrSE)",
      "Giáo viên tiếng Nhật",
      "Trợ lý giám đốc Nhật Bản",
    ],
    groups: [
      {
        title: "IT & Công nghệ (Thị trường Nhật)",
        items: [
          "Bridge Software Engineer (BrSE)",
          "IT Communicator (N2/N1)",
          "QA / Tester tiếng Nhật",
        ],
      },
      {
        title: "Thương mại & Sản xuất",
        items: [
          "Quản lý đơn hàng Merchandiser",
          "Thông dịch viên nhà máy Nhật",
          "Sales B2B thị trường Nhật Bản",
        ],
      },
    ],
  },

  // 26. Việc làm Tiếng Hàn (Topik)
  "Tiếng Hàn": {
    hotTags: [
      "Thông dịch viên tiếng Hàn",
      "Thư ký người Hàn Quốc",
      "Thu mua tiếng Hàn",
      "Sales dự án Hàn Quốc",
      "Trợ lý giám đốc tiếng Hàn",
    ],
    groups: [
      {
        title: "Doanh nghiệp FDI Hàn Quốc",
        items: [
          "Quản lý chất lượng tiếng Hàn",
          "Kế toán tiếng Hàn",
          "Thông dịch xưởng sản xuất",
        ],
      },
      {
        title: "Thương mại & Văn phòng",
        items: [
          "Trợ lý điều hành (Topik 5-6)",
          "Biên dịch tài liệu kỹ thuật",
          "Sales đại diện hãng Hàn Quốc",
        ],
      },
    ],
  },

  // 27. Việc làm Tiếng Trung (HSK)
  "Tiếng Trung": {
    hotTags: [
      "Thông dịch viên tiếng Trung",
      "Sourcing nguồn hàng Trung Quốc",
      "Xuất nhập khẩu tiếng Trung",
      "Trợ lý giám đốc Đài Loan/TQ",
      "Mua hàng Taobao / 1688",
    ],
    groups: [
      {
        title: "Nhà máy & Sản xuất",
        items: [
          "Quản lý xưởng tiếng Trung",
          "Quản lý chất lượng IQC/OQC",
          "Phiên dịch hiện trường công trường",
        ],
      },
      {
        title: "Logistics & TMĐT Trung - Việt",
        items: [
          "Mua hàng sàn TMĐT Trung Quốc",
          "Sales logistics tuyến Trung Quốc",
          "Khai báo hải quan cửa khẩu",
        ],
      },
    ],
  },

  // 28. Việc làm Tiếng Anh (IELTS, TOEIC)
  "Tiếng Anh": {
    hotTags: [
      "Chuyên viên thị trường quốc tế",
      "Customer Support tiếng Anh 24/7",
      "Giáo viên IELTS 7.5+",
      "Trợ lý tập đoàn đa quốc gia",
      "Account Manager Global",
    ],
    groups: [
      {
        title: "Doanh nghiệp Global & FDI",
        items: [
          "International Sales Executive",
          "Account Manager US/EU/APAC",
          "Hỗ trợ khách hàng quốc tế",
        ],
      },
      {
        title: "Giáo dục & Học thuật",
        items: [
          "Giảng viên IELTS / TOEIC",
          "Biên dịch viên tài liệu quốc tế",
          "Chuyên viên du học",
        ],
      },
    ],
  },

  // 29. Việc làm Remote / Làm từ xa
  Remote: {
    hotTags: [
      "Remote Software Engineer",
      "Remote Content Writer",
      "Virtual Assistant",
      "Remote Data Entry",
      "CSKH làm tại nhà",
      "Remote UI/UX Designer",
    ],
    groups: [
      {
        title: "Kỹ thuật & Công nghệ từ xa",
        items: [
          "Fullstack Developer (US/SG Remote)",
          "Frontend / Backend Developer",
          "DevOps Freelance",
        ],
      },
      {
        title: "Marketing & Sáng tạo tự do",
        items: [
          "SEO / Copywriting Freelance",
          "Video Editor Freelance",
          "Thiết kế đồ họa từ xa",
        ],
      },
    ],
  },

  // 30. Thực tập sinh / Mới tốt nghiệp
  "Thực tập sinh": {
    hotTags: [
      "Thực tập sinh IT / Lập trình",
      "Thực tập sinh Marketing",
      "Thực tập sinh Nhân sự (HR Intern)",
      "Thực tập sinh Kế toán",
      "Thực tập sinh Kinh doanh",
      "Management Trainee",
    ],
    groups: [
      {
        title: "Chương trình phát triển tài năng",
        items: [
          "Quản trị viên tập sự ngân hàng",
          "Fast-track Talent FMCG",
          "Graduate Trainee Program",
        ],
      },
      {
        title: "Thực tập có lương theo ngành",
        items: [
          "Thực tập sinh IT Tester / Dev",
          "Thực tập sinh Digital Marketing",
          "Thực tập sinh Thiết kế đồ họa",
          "Thực tập sinh Tuyển dụng",
        ],
      },
    ],
  },
};
