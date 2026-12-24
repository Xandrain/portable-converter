// Public-domain images (/tools/images/public-domain/): a page of links to free image
// archives, chosen for their size and clear reuse terms. No script work beyond the site's
// own: nothing is loaded from the archives until a link is followed.
import "../style.css";
import "../toolkit/tool.css";
import "./publicDomain.css";
import { rememberTool } from "../recent";
import { openPage } from "../open";

openPage();
for (const link of document.querySelectorAll(".pd-list a")) link.addEventListener("click", () => rememberTool(location.pathname));
