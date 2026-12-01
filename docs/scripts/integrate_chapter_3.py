import os
import sys
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn

sys.stdout.reconfigure(encoding='utf-8')

# Import our helper functions from build_chapter_3_docx
import build_chapter_3_docx as bld

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DOCS_DIR = os.path.dirname(SCRIPT_DIR)

def integrate_into_master():
    master_path = os.path.join(DOCS_DIR, "52300061_52300064.docx")
    backup_path = os.path.join(DOCS_DIR, "52300061_52300064_before_ch3_integration.docx")
    
    if not os.path.exists(backup_path):
        import shutil
        shutil.copyfile(master_path, backup_path)
        print(f"Created safety backup at {backup_path}")
        
    doc = docx.Document(master_path)
    
    # Locate Chapter 3 and Chapter 4
    idx_ch3 = None
    idx_ch4 = None
    
    for i, p in enumerate(doc.paragraphs):
        if "CHƯƠNG 3: PHÂN TÍCH YÊU CẦU" in p.text and i > 200:
            idx_ch3 = i
        elif "CHƯƠNG 4: THIẾT KẾ HỆ THỐNG" in p.text and i > 200:
            idx_ch4 = i
            break
            
    print(f"Found Chapter 3 at paragraph {idx_ch3}, Chapter 4 at {idx_ch4}")
    if idx_ch3 is None or idx_ch4 is None:
        print("Could not find Chapter 3 or Chapter 4 in master document!")
        return
        
    target_p = doc.paragraphs[idx_ch4]
    
    # We will remove paragraphs from idx_ch3 to idx_ch4 - 1
    paras_to_remove = [doc.paragraphs[k] for k in range(idx_ch3, idx_ch4)]
    
    # Create a builder helper that adds elements and moves them before target_p
    class DocumentProxy:
        def __init__(self, doc, target_elem):
            self.doc = doc
            self.target = target_elem
            
        def add_paragraph(self, *args, **kwargs):
            p = self.doc.add_paragraph(*args, **kwargs)
            self.target.addprevious(p._p)
            return p
            
        def add_table(self, rows, cols, *args, **kwargs):
            t = self.doc.add_table(rows, cols, *args, **kwargs)
            self.target.addprevious(t._tbl)
            return t
            
    proxy = DocumentProxy(doc, target_p._p)
    
    print("Building full Chapter 3 into master document...")
    bld.build_full_chapter_3(proxy)
    
    # Remove old placeholder paragraphs
    for p in paras_to_remove:
        p._p.getparent().remove(p._p)
        
    out_integrated_path = os.path.join(DOCS_DIR, "52300061_52300064_hoan_thien_chuong_3.docx")
    doc.save(out_integrated_path)
    print(f"Successfully integrated Chapter 3 into {out_integrated_path}!")

if __name__ == '__main__':
    integrate_into_master()
