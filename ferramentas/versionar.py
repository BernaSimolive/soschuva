"""Marca a versão em todos os endereços de arquivos do SOSChuva (?v=N).
Assim nenhum cache no caminho (navegador, rede da empresa, operadora) entrega um arquivo antigo:
cada versão publicada tem endereços novos. Uso: python3 ferramentas/versionar.py 26
"""
import re, sys, pathlib
v = sys.argv[1]
raiz = pathlib.Path(__file__).resolve().parent.parent
padrao_js = re.compile(r"""(from\s+['"])(\.{1,2}/[^'"?]+\.js)(\?v=\d+)?(['"])""")
for f in list((raiz / 'js').rglob('*.js')):
    s = f.read_text(encoding='utf-8')
    s2 = padrao_js.sub(lambda m: f"{m[1]}{m[2]}?v={v}{m[4]}", s)
    if f.name == 'versao.js':
        s2 = re.sub(r"VERSAO_APP = '\d+'", f"VERSAO_APP = '{v}'", s2)
    if s2 != s: f.write_text(s2, encoding='utf-8')
idx = raiz / 'index.html'
s = idx.read_text(encoding='utf-8')
s = re.sub(r'(href="css/style\.css)(\?v=\d+)?"', rf'\1?v={v}"', s)
s = re.sub(r'(src="js/app\.js)(\?v=\d+)?"', rf'\1?v={v}"', s)
idx.write_text(s, encoding='utf-8')
(raiz / 'versao.txt').write_text(v + '\n', encoding='utf-8')
sw = raiz / 'sw.js'
s = sw.read_text(encoding='utf-8')
s = re.sub(r"const VERSAO = 'soschuva-v\d+';", f"const VERSAO = 'soschuva-v{v}';", s)
s = re.sub(r"'\./(js/[^'?]+\.js|css/style\.css)(\?v=\d+)?'", rf"'./\1?v={v}'", s)
sw.write_text(s, encoding='utf-8')
print('versão', v)
