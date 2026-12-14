"""Public PageSpeed field-data lookup. Absence or quota errors are not a passing score."""
import json
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path
targets = {
    "research": "https://www.sssrobotics.com/archive/robot-learning-gait-policies/",
    "image": "https://www.sssrobotics.com/archive/llm-02-design-image-processing-guide/",
}
metrics = ("LARGEST_CONTENTFUL_PAINT_MS", "CUMULATIVE_LAYOUT_SHIFT_SCORE", "INTERACTION_TO_NEXT_PAINT")
out = {}
for label, url in targets.items():
    endpoint = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + urllib.parse.urlencode({"url":url,"strategy":"mobile","category":"performance"})
    try:
        with urllib.request.urlopen(endpoint,timeout=75) as response:
            data=json.load(response)
        entry={}
        for name,key in (("page","loadingExperience"),("origin","originLoadingExperience")):
            obj=data.get(key,{})
            values={k:obj.get("metrics",{}).get(k) for k in metrics if k in obj.get("metrics",{})}
            entry[name]={"id":obj.get("id"),"overall_category":obj.get("overall_category"),"metrics":values,"available":bool(values)}
        out[label]=entry
    except urllib.error.HTTPError as e:
        out[label]={"available":False,"reason":"HTTP "+str(e.code)}
    except Exception as e:
        out[label]={"available":False,"reason":type(e).__name__}
    print("PUBLIC_FIELD "+json.dumps({"name":label,**out[label]},ensure_ascii=False),flush=True)
Path("archive-live-reports").mkdir(exist_ok=True)
Path("archive-live-reports/field.json").write_text(json.dumps(out,indent=2),encoding="utf-8")
