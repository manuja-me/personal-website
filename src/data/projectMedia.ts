import type { ImageMetadata } from "astro";
import gHelperLinuxImage from "../assets/projects/g-helper-linux.png";
import zenithHeatmapImage from "../assets/projects/zenith-heatmap.png";
import zenithPlannerImage from "../assets/projects/zenith-planner.png";
import zenithPinImage from "../assets/projects/zenith-pin.png";
import vulnRadarImage from "../assets/projects/vulnradar.png";
import type { Project, ProjectImage } from "./projects";

export interface ProjectMediaEntry {
  image?: ProjectImage;
  gallery?: ProjectImage[];
  ogImage?: ImageMetadata | ProjectImage;
}

export const projectMedia: Record<string, ProjectMediaEntry> = {
  "g-helper-linux": {
    image: {
      src: gHelperLinuxImage,
      alt: "G-Helper Linux desktop window showing thermal profile controls, an eight-point CPU and GPU fan curve editor, and an 80 percent battery charge limit slider",
    },
  },
  zenith: {
    image: {
      src: zenithHeatmapImage,
      alt: "Zenith Habit Tracker interface showing a 52-week green consistency heatmap and daily habits checklist with streak counters",
      caption: "52-week consistency heatmap",
    },
    gallery: [
      {
        src: zenithPlannerImage,
        alt: "Zenith Habit Tracker daily planner view displaying a time-blocked schedule, focus progress summary, and keyboard navigation hints",
        caption: "Daily planner schedule",
      },
      {
        src: zenithPinImage,
        alt: "Zenith Habit Tracker privacy lock screen requesting a 6-digit Scrypt PIN to unlock the local habit log",
        caption: "6-digit PIN lock screen",
      },
    ],
  },
  vulnradar: {
    image: {
      src: vulnRadarImage,
      alt: "VulnRadar desktop security report displaying an A+ grade, HTTP response header checks, TLS 1.3 cipher details, and SPF and DMARC audit findings",
    },
  },
};

export function getProjectMedia(project?: Project): ProjectMediaEntry {
  if (!project) return {};
  const entry = projectMedia[project.slug];
  return {
    image: project.image ?? entry?.image,
    gallery: project.gallery ?? entry?.gallery,
    ogImage: project.ogImage ?? entry?.ogImage,
  };
}
