# Open Inbox DocumentCloud Add-On - Developer Guide

## Overview
Open Inbox is a DocumentCloud Add-On that converts DocumentCloud documents into browsable email-like interfaces. It extracts metadata from document tags, creates SQLite databases, and deploys them to GitHub Pages for viewing.

## Project Structure

### Core Files
- **main.py** - DocumentCloud Add-On logic that processes documents and creates SQLite databases
- **index.html** - Main email explorer interface (single-page app)
- **collections.html** - Collections browser page
- **config.yaml** - DocumentCloud Add-On configuration
- **requirements.txt** - Python dependencies
- **.github/workflows/run-addon.yml** - GitHub Actions workflow for DocumentCloud

### Collections Directory
- **collections/*.db** - SQLite database files created by the Add-On
- **collections/index.json** - Metadata about available collections (manually maintained currently)

## Key Features

### Working Features
- Extracts email metadata from DocumentCloud document tags (from, to, subject, date)
- **Regex fallback extraction** - When tags are not available, uses regex patterns to extract metadata from document text
- **Permalink functionality** - Direct URLs to specific emails with copy/share capability
- Creates SQLite databases with email-like structure
- Commits databases to GitHub repository via API
- Web interface for browsing/searching emails with Gmail-like interface
- Links back to original DocumentCloud documents
- Dynamic collection titles from database metadata
- Mobile-responsive design
- Browser back/forward navigation support
- **Gzip compression** - Content chunks are gzip-compressed (70-80% size reduction)
- **Full-text body search** - Flexsearch-powered search across email body content

### Removed/Non-functional Features
- **Starred emails** - Removed (was not implemented)
- **Sent folder** - Removed (emails don't have folder field populated)
- **Upload button** - Replaced with Help/About modal

## Database Schema

### Tables
1. **emails** - Main email records table
   - document_id (unique DC identifier)
   - sender_email, sender_name
   - recipient_email, recipient_name
   - subject, body, preview
   - date_sent
   - metadata (JSON - includes document_url)

2. **collection_info** - Metadata about the collection
   - id, name, display_name
   - created_at, record_count

3. **contacts** - Extracted email addresses
4. **email_search** - FTS5 virtual table for full-text search

## Known Issues & Solutions

### Mobile Loading Issues
- **Problem**: Call stack exceeded when converting large arrays to base64
- **Solution**: Skip localStorage caching on mobile devices, use chunked processing on desktop

### Custom Domain SSL
- **Problem**: Shows "Not Secure" on custom domains
- **Solution**: Enable "Enforce HTTPS" in GitHub Pages settings, ensure proper DNS configuration

### Button Event Listeners
- **Problem**: Buttons stop working when elements don't exist
- **Solution**: Always check if DOM elements exist before adding event listeners

## Development Tips

### Testing Locally
```bash
# Test the Add-On locally
python main.py --query "your search query"

# Serve the web interface locally
python -m http.server 8000
# Then visit http://localhost:8000
```

### Debugging Mobile
1. Enable mobile browser dev tools:
   - iOS: Settings → Safari → Advanced → Web Inspector
   - Android: Chrome DevTools remote debugging
2. Check console for detailed logging added throughout

### Adding New Collections
When the Add-On creates a new database:
1. It automatically commits to `collections/[id]_[name].db`
2. You need to manually update `collections/index.json` with metadata
3. Future improvement: Auto-update index.json in main.py

### URL Structure
- Collections page: `/collections.html`
- View collection: `/?emails=[collection_id]`
- The site works on both:
  - `morisy.github.io/open-inbox/`
  - `morisy.com/open-inbox/` (custom domain)

## Common Commands

### Lint and Type Checking
```bash
# Currently no linting configured
# TODO: Add ruff or flake8 for Python
# TODO: Add eslint for JavaScript in HTML
```

### Git Operations
```bash
# The Add-On auto-commits databases
# Manual commits for code changes:
git add .
git commit -m "Your message"
git push origin main
```

## Architecture Decisions

### Why Single HTML Files?
- Simplicity for GitHub Pages hosting
- No build process required
- SQL.js allows client-side SQLite queries
- Self-contained, works offline once loaded

### Why GitHub as Database Storage?
- Free hosting via GitHub Pages
- Version control for data
- No backend server needed
- DocumentCloud Add-Ons can commit directly via GitHub API

### Database Size Limits
- GitHub API: 100MB per file (we limit to 50MB)
- localStorage: ~10MB (skip on mobile)
- SQL.js can handle large databases client-side

### Gzip Compression
Content chunks are compressed with gzip (level 9) for optimal size reduction:
- Typical compression ratio: 70-80% size reduction
- Decompression handled client-side via pako library
- Manifest includes `compressed: true` flag for each chunk
- Backward compatible: loader checks file extension and manifest flag

### Full-Text Body Search
Uses Flexsearch for client-side full-text search across email bodies:
- **Background indexing**: Chunks are indexed progressively using `requestIdleCallback`
- **Combined search**: Results combine metadata matches (subject, sender, preview) with body matches
- **Search indicator**: UI shows when body search is included in results
- **Library**: Flexsearch 0.7.43 loaded from CDN

#### How It Works
1. On page load, Flexsearch document index is initialized
2. Chunks are loaded and indexed in the background
3. When searching, both metadata (SQL) and body (Flexsearch) are queried
4. Results are merged and deduplicated by document_id
5. Search placeholder updates when body search becomes available

### Service Worker (Offline Support)
A service worker (`sw.js`) provides offline caching:
- **Static assets**: HTML, JS, CSS cached on install
- **Chunk caching**: Content chunks cached on first load
- **Stale-while-revalidate**: Static assets served from cache while updating in background
- **Cache-first for data**: Chunks and databases served from cache when offline

### Adaptive Chunk Sizing
Chunks are now sized based on content rather than fixed email count:
- **Target size**: ~1.5MB compressed per chunk
- **Dynamic estimation**: Samples first emails to estimate compression ratio
- **Bounds**: Minimum 50 emails, maximum 1000 emails per chunk
- **Better balance**: Large emails get fewer per chunk, small emails get more

### Smart Prefetching
Multiple prefetching strategies for faster email access:
- **Adjacent chunks**: Prefetches ±1 chunk around current view
- **Sender-based**: When viewing an email, prefetches other emails from same sender
- **Scroll direction**: Can prefetch in scroll direction (up/down)
- **Background prefetch**: Optional full collection prefetch for offline use

### Virtual Scrolling
For large email lists (200+ emails), virtual scrolling renders only visible items:
- **Performance**: Only renders ~20-30 items instead of thousands
- **Memory efficient**: Reuses DOM elements as user scrolls
- **Smooth scrolling**: Maintains scroll position and performance
- **Auto-enabled**: Kicks in automatically for large collections

### Search Highlighting
Search terms are highlighted in results:
- **List view**: Highlights matches in sender, subject, and preview
- **Email body**: Highlights search terms in full email content
- **Multi-term**: Supports multiple search terms with separate highlighting
- **Safe**: HTML-safe highlighting that doesn't break markup

### Thread Grouping
Emails can be grouped by conversation thread:
- **Toggle**: "Group threads" checkbox in header
- **Subject matching**: Groups emails with same subject (ignoring Re:/Fwd: prefixes)
- **Collapsible**: Thread groups can be expanded/collapsed
- **Message count**: Shows number of emails in each thread

### Progress Indicators
Visual feedback for loading and indexing:
- **Position**: Fixed bottom-right corner indicator
- **Progress bar**: Shows completion percentage
- **Status text**: Describes current operation
- **Auto-hide**: Disappears when operation completes

## Regex Email Extraction

### When Tags Are Missing
The Add-On now includes regex-based extraction as a fallback when DocumentCloud tags are not available. It looks for common email patterns in the document text:

#### Supported Patterns
- **From:** `From: sender@example.com` or `From: John Doe <john@example.com>`
- **To:** `To: recipient@example.com` (also handles Cc: lines)
- **Subject:** `Subject: Email subject line`
- **Date:** `Sent: Monday, January 1, 2007 11:31 AM` (supports various formats)

#### Date Formats Supported
- `Sunday, November 14, 2004 8:54 PM`
- `January 1, 2007 11:31 AM`
- Standard ISO dates and many other common formats

### Testing
Use `test_regex_extraction.py` to test regex patterns on sample emails in the `sample_emails/` directory.

## Permalink Functionality

### How It Works
Each email gets a unique, shareable URL that opens directly to that specific email in any collection.

#### URL Format
```
https://morisy.github.io/open-inbox/?emails=collection_id#email/document_id
```

#### Usage
1. **View any email** → URL automatically updates with permalink hash
2. **Copy permalink** → Click the link icon (🔗) in the top-right header
3. **Share URL** → Recipients open directly to the specific email
4. **Browser navigation** → Back/forward buttons work seamlessly

#### Features
- **Automatic URL updates** when viewing emails
- **Copy to clipboard** functionality with toast notifications
- **Deep linking** - shared URLs open directly to emails
- **Browser history** integration with proper back/forward behavior
- **Fallback handling** for invalid email IDs

#### Technical Implementation
- Uses URL hash fragments (`#email/document_id`)
- Hash change events handle navigation
- Email document ID stored in header button for copying
- Graceful degradation when emails don't exist

#### Example URLs
```bash
# Collection homepage
https://morisy.github.io/open-inbox/?emails=01c70a04_More_Jeb

# Specific email permalink  
https://morisy.github.io/open-inbox/?emails=01c70a04_More_Jeb#email/26296733
```

## Future Improvements

### High Priority
1. **Scale beyond 25MB GitHub API limit** - Current capacity ~500-800 emails per collection
2. Add pagination or virtual scrolling for large email lists  
3. Improve mobile performance with lazy loading
4. **Auto-update collections/index.json when creating new databases** (currently manual)

### Nice to Have
1. Export functionality (CSV, JSON)
2. Advanced search filters (date range, attachments)
3. Email threading visualization
4. Bulk operations on emails
5. Progressive Web App features

## DocumentCloud Add-On Specifics

### Required Environment Variables
- `TOKEN` - GitHub personal access token (set in DocumentCloud Add-On settings)
- `GITHUB_REPO` - Repository name (owner/repo format)

### Add-On Parameters
- `collection_name` - Name for the email collection
- `date_format` - Date parsing format (default: %Y-%m-%d)

### How DocumentCloud Runs This
1. User selects documents in DocumentCloud
2. Runs Add-On which calls main.py
3. Add-On extracts metadata from doc.data tags
4. Creates SQLite database
5. Commits to GitHub via API
6. Returns GitHub Pages URL to user

### Common Add-On Methods
```python
# From documentcloud.addon import AddOn
self.set_progress(0-100)  # Update progress bar
self.set_message("Status")  # Update status message
self.upload_file(file)  # Upload file back to DocumentCloud
self.send_mail("Subject", "Body")  # Email user
```

### Accessing Document Data
```python
# Document metadata stored in doc.data dictionary
doc.data.get('from')  # Get sender
doc.data.get('to')    # Get recipient
doc.data.get('subject')  # Get subject
doc.data.get('docDate')  # Get document date

# Document properties
doc.id  # Unique document ID
doc.title  # Document title
doc.full_text  # Full extracted text
doc.page_count  # Number of pages
doc.source  # Source of document
doc.created_at  # When uploaded
doc.canonical_url  # Public URL
```

## SoftTimeOutAddOn Implementation

### How It Works
The Add-On uses DocumentCloud's `SoftTimeOutAddOn` class to handle large document sets that may exceed the GitHub Actions timeout limit (15 minutes). Here's how it works:

#### Key Configuration
```python
from documentcloud.addon import SoftTimeOutAddOn

class OpenInbox(SoftTimeOutAddOn):
    # Set soft timeout to 4 minutes (240 seconds)
    soft_time_limit = 240
```

#### Automatic Timeout Handling
1. **Single Run Processing**: The Add-On processes ALL documents in one run (no artificial batching)
2. **Natural Timeout Detection**: When approaching the 4-minute soft timeout, SoftTimeOutAddOn automatically:
   - Calls `cleanup()` method to save progress state
   - Restarts the GitHub Actions job automatically
   - Calls `restore()` method to resume from saved state

#### State Management
- **cleanup()**: Saves `processed_doc_ids` to `cache/processed_docs.json` when timeout occurs
- **restore()**: Loads previously processed document IDs to avoid reprocessing
- **Automatic Restart**: DocumentCloud handles job restart - no manual intervention needed

#### Storage Optimization
- **Body Text**: 50KB limit per email (50x increase from original 1KB)
- **Search Text**: 100KB limit per email (10x increase from original 10KB)
- **Capacity**: ~500-800 full emails per 25MB GitHub API limit
- **Database Size**: ~18-20KB per email average

#### Important Notes
- **Don't Force Batching**: Let SoftTimeOutAddOn handle timeouts naturally
- **Single Database**: Creates one database with all emails (not batch files)
- **Timeout Setting**: GitHub Actions timeout (15 min) should be longer than soft timeout (4 min)
- **No Manual Restarts**: System handles restarts automatically on timeout

#### Reference Implementation
Based on the DocumentCloud Filecoin Export Add-On pattern. The key insight is that SoftTimeOutAddOn handles **natural timeouts**, not artificial batching.

## Security Considerations
- Never commit secrets/keys to repository
- Document URLs are public in DocumentCloud
- Databases are publicly accessible via GitHub Pages
- No authentication on the web interface

## Contact & Resources

### DocumentCloud Documentation
- **Add-On Tutorial**: https://github.com/MuckRock/documentcloud-hello-world-addon/wiki
- **Add-On Python Library**: https://github.com/MuckRock/python-documentcloud-addon
- **DocumentCloud API**: https://www.documentcloud.org/help/api/
- **Python Client Library**: https://github.com/MuckRock/python-documentcloud
- **Add-On Development Guide**: https://github.com/MuckRock/documentcloud-hello-world-addon/wiki/Add-On-Development

### Key API Endpoints
- Document data structure: https://www.documentcloud.org/help/api/#documents
- Document metadata (doc.data): Stored as key-value pairs accessible via `doc.data`
- Full text access: `doc.full_text` or `doc.get_full_text()`

### Reusable GitHub Workflows
- **Official Workflow**: https://github.com/MuckRock/documentcloud-addon-workflows
- Used in `.github/workflows/run-addon.yml`

### This Add-On
- **Open Inbox Add-On Page**: https://www.documentcloud.org/add-ons/morisy/open-inbox/
- **Repository**: https://github.com/morisy/open-inbox
- **Live Site**: https://morisy.github.io/open-inbox/