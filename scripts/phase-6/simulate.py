"""Extrapolate hypothetical monthly workloads from measured render baselines."""
import argparse
import json
from pathlib import Path

PROFILES = {
    # (simple jobs, complex jobs, minutes per simple job, minutes per complex job)
    "Free":(3,0,.5,0), "Casual":(8,2,1,1.5), "Moderate":(12,6,2,3),
    "Pro":(15,18,3,4), "Power User":(30,40,4,5),
}


def simulate(simple,complexity,rates):
    results={}
    for profile,(simple_jobs,heavy_jobs,s_minutes,h_minutes) in PROFILES.items():
        mins=simple_jobs*s_minutes+heavy_jobs*h_minutes
        measure=lambda key: simple_jobs*s_minutes*simple[key]+heavy_jobs*h_minutes*complexity[key]
        seconds=measure("wallSecondsPerMinute")
        cpu=measure("cpuSecondsPerMinute")
        gigabytes=measure("outputGbPerMinute")
        results[profile]={"jobs":simple_jobs+heavy_jobs,"videoMinutes":mins,
                          "estimatedWallHours":round(seconds/3600,3),"estimatedCpuHours":round(cpu/3600,3),
                          "estimatedOutputGb":round(gigabytes,3),
                          "localElectricityEur":round(seconds/3600*rates.local_watts/1000*rates.eur_kwh,3),
                          "cloudComputeEur":round(seconds/3600*rates.cloud_eur_hour,3),
                          "cloudOutputStorageEurPerMonth":round(gigabytes*rates.cloud_eur_gb_month,3),
                          "sampledSequentialRamCeilingMib":max(simple["rssMiB"],complexity["rssMiB"] if heavy_jobs else 0)}
    return results


def baseline(path,length):
    data=json.loads(Path(path).read_text())
    if data["exitCode"] or length<=0 or not data["disk"]["outputBytes"]:raise ValueError("Erfolgreicher Messbericht und echte Videodauer erwartet.")
    return {"wallSecondsPerMinute":60*data["wallSeconds"]/length,
            "cpuSecondsPerMinute":60*(data["cpu"]["userSeconds"]+data["cpu"]["systemSeconds"])/length,
            "outputGbPerMinute":60*data["disk"]["outputBytes"]/length/1e9,
            "rssMiB":data["memory"]["peakProcessTreeRssMiB"]}


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("simple");cli.add_argument("simple_seconds",type=float)
    cli.add_argument("complex");cli.add_argument("complex_seconds",type=float)
    cli.add_argument("--local-watts",type=float,default=45);cli.add_argument("--eur-kwh",type=float,default=.3)
    cli.add_argument("--cloud-eur-hour",type=float,default=.20);cli.add_argument("--cloud-eur-gb-month",type=float,default=.025)
    args=cli.parse_args()
    if not all(0<=getattr(args,key)<1e6 for key in ("local_watts","eur_kwh","cloud_eur_hour","cloud_eur_gb_month")):
        cli.error("Positive hypothetische Preise erwartet.")
    a,b=baseline(args.simple,args.simple_seconds),baseline(args.complex,args.complex_seconds)
    print(json.dumps({"kind":"hypothetical","rates":{k:getattr(args,k) for k in ("local_watts","eur_kwh","cloud_eur_hour","cloud_eur_gb_month")},
                      "profiles":simulate(a,b,args)},indent=2))
