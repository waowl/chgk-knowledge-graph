# Статический граф ЧГК

После экспорта эта папка содержит только `index.html`, CSS, JavaScript и JSON-данные. Её можно выложить на GitHub Pages, Cloudflare Pages или Netlify без Python-сервера.

Для GitHub Pages добавлен пустой файл `.nojekyll`, чтобы Pages отдавал статические JSON-файлы напрямую, без обработки Jekyll.

## Сборка

```bash
cd /home/sergey/work/chgk
.venv/bin/python knowledge_graph_static/export_static.py
```

## Локальная проверка

Браузер не позволяет приложению читать JSON при открытии через `file://`, поэтому для проверки нужен любой статический HTTP-сервер:

```bash
cd /home/sergey/work/chgk/knowledge_graph_static
../.venv/bin/python -m http.server 8001
```

Откройте `http://127.0.0.1:8001`.

Данные разбиты на JSON-файлы по области, году и двухсимвольному префиксу идентификатора. Поэтому страница факта имеет постоянный маршрут `#/fact/<id>`, а не требует сотен тысяч отдельных HTML-файлов.
