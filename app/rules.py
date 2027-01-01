"""Rules-only extraction. Used when the AI service is missing or down. English requests only."""
import re

_MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
_DATE = rf"(?:\d{{1,2}}(?:st|nd|rd|th)?(?: of)? {_MONTH}(?: \d{{4}})?|{_MONTH} \d{{1,2}}(?:st|nd|rd|th)?(?:,? \d{{4}})?|\d{{1,2}}[/-]\d{{1,2}}(?:[/-]\d{{2,4}})?)"
_COUNT = r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)"
_STUFF = r"(?:photos?|pictures?|images?|text|content|copy|prices?|logo|videos?|menu|details|descriptions?)"
_TIME = r"\d{1,2}(?::\d\d)? ?(?:am|pm)?"

_FESTIVAL = r"(?:diwali|deepavali|holi|eid|ramadan|christmas|new year(?:'s)?|easter|navratri|durga puja|onam|pongal|raksha bandhan|valentine's day|black friday)"

# (decision, feature kind, pattern). The quote is group 1 if the pattern has one, otherwise the whole match.
RULES = [(d, k, re.compile(rx, re.I)) for d, k, rx in [
    ("deliverable", None, r"\b(?:(?:e-?commerce|portfolio) (?:web ?site|site|store|app)|web ?site|web app|mobile app|landing page|online (?:shop|store)|portfolio|app|site|logo|dashboard|portal|booking page)\b(?! like that)"),
    ("pages", None, r"\b(?!(?:the|a|an|each|every|this|that|web|landing|per|many|more|some|few|all|any|other|which|what|how|of|and|or|my|our|your|extra|new|main|first)\b)[a-z']+ pages?\b"),
    ("pages", None, r"\b\d+ pages?\b"),
    ("pages", None, r"\babout (?:me|us)\b(?! page)"),
    ("pages", None, r"\bcontact(?: us)?(?= ?(?:[.,;\n]|$))"),
    ("features", "order_form", r"\b(?:order form|online orders?|online ordering|(?:take|place|accept) orders|pre-?orders?|shopping cart|checkout|cart)\b"),
    ("features", "booking", r"\b(?:bookings?|book (?:an? )?(?:slot|table|appointment|room|court|class)(?:e?s)?|appointment bookings?|appointments?|reservations?)\b"),
    ("features", "contact_form", r"\b(?:contact form|enquiry form|inquiry form)\b"),
    ("features", "payment", r"\b(?:online payments?|payments? online|pay online|pay (?:monthly|weekly|by card)|card payments?|(?:accept|take) payments?|payment gateway|upi|razorpay|stripe)\b"),
    ("features", "login", r"\b(?:log ?in|sign ?in|sign ?up|user accounts?|customer accounts?|member area|registration)\b"),
    ("features", "catalogue", r"\b(?:catalogue|catalog|product list(?:ing)?|blog|gallery)\b"),
    ("features", "languages", r"\b(?:multilingual|bilingual|(?:english|hindi|marathi|tamil|gujarati|bengali|telugu|kannada|punjabi|urdu|french|spanish) and (?:english|hindi|marathi|tamil|gujarati|bengali|telugu|kannada|punjabi|urdu|french|spanish))\b"),
    ("languages", None, r"\b(?:english|hindi|marathi|tamil|gujarati|bengali|telugu|kannada|punjabi|urdu|french|spanish) and (?:english|hindi|marathi|tamil|gujarati|bengali|telugu|kannada|punjabi|urdu|french|spanish)\b"),
    ("features", "other", r"\b(?:export (?:to|as) \w+|wishlist|search bar|live chat|newsletter|map|whatsapp button|reviews|calendar|countdown|calculator)\b"),
    ("features", "other", r"\b(?:like (?-i:[A-Z])\w+|similar to \w+)"),
    ("content", None, rf"\b(?:i|we|you)(?:['’]ll| will| can| should)? (?:send|provide|supply|write|share|give|take)(?: you)? [^.,;!?\n]*?\b{_STUFF}\b(?: and (?:the )?{_STUFF}\b)?"),
    ("visual_style", None, r"\b(?:nice|modern|simple|clean|minimal(?:ist)?|beautiful|professional|elegant|attractive|stylish|sleek|premium|fancy|user[- ]friendly|eye[- ]catching|cool)\b"),
    ("visual_style", None, r"\b(?:dark|light|red|blue|green|yellow|black|white|orange|pink|purple|gold)(?: and (?:red|blue|green|yellow|black|white|orange|pink|purple|gold))? (?:theme|colou?rs?|background)\b"),
    ("visual_style", None, r"\bcolou?rs? (?:should be|must be|are|:) ?((?!not\b)[^.,;!?\n]+)"),
    ("visual_style", None, r"\b(?:like|similar to) (?:www\.)?[\w-]+\.(?:com|in|org|net|co|io)\b"),
    ("deadline", None, rf"\b(?:by|before|until|for) {_FESTIVAL}\b"),
    ("deadline", None, rf"\b(?:(?:live |ready |done |finished )?(?:by|before|on|until) )?{_DATE}(?!\w)"),
    ("deadline", None, rf"\b(?:with)?in {_COUNT} (?:days?|weeks?|months?)\b"),
    ("deadline", None, r"\b(?:asap|as soon as possible|urgent(?:ly)?|quickly|soon|immediately|(?:this|next) (?:week|month))\b"),
    ("budget", None, r"(?:₹|\$|€|£|\brs\.? ?|\binr ?|\busd ?)\d(?:[\d,.]*\d)?(?: ?(?:k|lakhs?)\b)?|\b\d[\d,.]* ?(?:k|lakhs?|rupees|rs|inr|dollars|usd|euros|pounds)\b"),
    ("budget", None, r"\bbudget(?: is| of|:)? (\d(?:[\d,.]*\d)?)(?![\d,]|\.\d)(?! ?(?:k|lakhs?|rupees|rs|inr|dollars|usd|euros|pounds)\b)"),
    ("budget", None, r"\b(?:cheap|affordable|(?:low|small|tight) budget|reasonable price|low cost|budget is flexible)\b"),
    ("purpose", None, r"\b(?:aimed at|targeting|to (?:attract|reach|sell to|get more)|so (?:that )?(?:customers|people|visitors|students|parents) can) [^.,;!?\n]+"),
    ("technical", None, r"\b(?:wordpress|shopify|wix|squarespace|react|android|ios|mobile[- ]friendly|works? on (?:phones?|mobiles?)|google sheets?|tally|excel)\b"),
    ("technical", None, r"\b(?:must|should|needs? to|has to) (?:use|work with|integrate with|connect to) [^.,;!?\n]+"),
    ("approver", None, r"\b(?:[a-z']+ ){1,3}(?:will |must |has to |should )?(?:approve|sign off)\b(?: [^.,;!?\n]+)?|\bfinal (?:say|approval|decision)\b[^.,;!?\n]*"),
    ("done", None, r"\b(?:finished|done|complete)(?: only)? when [^.;!?\n]+"),
    ("done", None, rf"\b{_COUNT} rounds? of (?:changes|revisions|edits)\b"),
    ("order_limits", None, rf"\b{_TIME} ?(?:to|-|–|until) ?{_TIME}(?!\w)"),
    ("order_limits", None, rf"\b(?:maximum|max|up to|only) {_COUNT} (?:orders?|bookings?|jars?)(?: (?:a|per) (?:day|week))?\b"),
    ("delivery", None, r"\b(?:home delivery|pick-?up only|deliver(?:y)? (?:only )?(?:to|in|within|across) [^.,;!?\n]+|cash on delivery)\b"),
    ("order_notice", None, r"\b(?:orders?|bookings?)(?: should| must| will)? (?:come|go|be sent|sent) to (?:my|our) [^.,;!?\n]+"),
    ("cancellation", None, r"\b(?:no cancellations?|cancel (?:up to|until|before) [^.,;!?\n]+)\b"),
    ("refunds", None, r"\bno refunds?\b"),
    ("domain", None, r"\b(?:i|we) (?:already )?(?:own|have|bought) (?:a |the |our |my )?domain\b(?: (?:[^.,;!?\n]|\.(?=\w))+)?"),
]]


def extract(text: str) -> list[dict]:
    out = []
    for decision, kind, rx in RULES:
        for m in rx.finditer(text):
            quote = m.group(m.lastindex or 0).strip()
            if decision == "order_limits" and not re.search(r"am|pm|order|booking|jar", quote, re.I):
                continue
            if decision == "budget" and _is_item_price(text, m.start(), m.end()):
                continue
            out.append({"decision": decision, "kind": kind, "value": quote, "quote": quote})
    return out


def _is_item_price(text: str, start: int, end: int) -> bool:
    """'Each jar costs 200 rupees' is a price, not the project budget."""
    left = re.split(r"[.!?\n]", text[:start])[-1]
    right = re.split(r"[.!?\n]", text[end:])[0]
    around = left + " " + right
    return bool(re.search(r"\b(each|per|costs?|sells?|priced)\b", around, re.I)) and not re.search(r"budget|spend", around, re.I)
