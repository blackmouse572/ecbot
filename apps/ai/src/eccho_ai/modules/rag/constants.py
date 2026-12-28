# Stored on the knowledge item as its error and shown to the owner (#165).
# apps/app matches these exact strings to translate them.
URL_NOT_PUBLIC = (
    "This page is not publicly reachable. Use a link anyone can open on the "
    "internet, not localhost or a private network address."
)
URL_FETCH_FAILED = (
    "Could not read this page. Check that the link opens in a browser without "
    "signing in, then process it again."
)

# Documents a File item may also send to customers, by MIME type, with the
# extension their file name gets. A channel that can't take one sends its link.
MEDIA_DOC_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "text/plain": ".txt",
    "text/markdown": ".md",
    "text/html": ".html",
}

# A shared link (Google Sheets, Docs, Slides) read without signing in.
LINK_MAX_ROWS = 5000
LINK_NOT_SHARED = (
    "This file is not shared publicly. Share it so anyone with the link can "
    "view, then process it again."
)
LINK_TOO_MANY_ROWS = (
    "This file has more than 5,000 rows. Split it into smaller files, then "
    "add each link."
)
