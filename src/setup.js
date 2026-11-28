import { contentModules, layouts, views } from "./document.js";
import { markdownModule } from "./markdown.js";
import { verticalFlow, scrollView } from "./presentation.js";

contentModules.set("markdown", markdownModule);
layouts.set("vertical-flow", verticalFlow);
views.set("scroll", scrollView);
