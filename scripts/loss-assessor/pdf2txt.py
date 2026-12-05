import sys, fitz
sys.stdout.reconfigure(encoding='utf-8')
doc = fitz.open(sys.argv[1])
with open(sys.argv[2], 'w', encoding='utf-8') as f:
    for i, p in enumerate(doc):
        f.write(f"\n=====PAGE {i+1}=====\n")
        f.write(p.get_text())
print(len(doc))
