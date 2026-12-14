import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IS_DEV_ENVIRONMENT } from "@/lib/utils/const";
import useResizeObserver from "@/lib/hooks/useResizeObserver";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { WORKING_MODE } from "@/views/selectMode";
import { MarkingsInfo } from "./markings-info/markings-info";
import { DebugInfo } from "./debug-info/debug-info";
import { SignatureParamsInfo } from "./signature-params/signature-params-info";
import { ExpertMetadataPanel } from "./expert-metadata/expert-metadata-panel";

const enum TABS {
    MARKINGS = "markings",
    EXPERT_METADATA = "expert-metadata",
    PARAMETERS = "parameters",
    DEBUG = "debug",
}

export function InformationTabs() {
    const { t } = useTranslation();

    const workingMode = WorkingModeStore.use(state => state.workingMode);
    const isSignatureMode = workingMode === WORKING_MODE.SIGNATURE;

    const initialTab = TABS.MARKINGS;
    const [tableHeight, setTableHeight] = useState(0);

    const ref = useResizeObserver<HTMLDivElement>(target => {
        const tabpanel = target.querySelector(
            '[role="tabpanel"]'
        ) as HTMLElement | null;
        if (tabpanel === null) return;

        const virtuosoScroller = tabpanel.querySelector(
            '[data-test-id="virtuoso-scroller"]'
        ) as HTMLElement | null;
        if (virtuosoScroller === null) return;

        setTableHeight(
            target.offsetTop + target.clientHeight - virtuosoScroller.offsetTop
        );
    });

    return (
        <Tabs
            ref={ref}
            defaultValue={initialTab}
            className="w-full flex flex-col items-center flex-grow p-1.5"
        >
            <TabsList className="w-fit flex space-x-1">
                <TabsTrigger value={TABS.MARKINGS}>{t("Markings")}</TabsTrigger>

                <TabsTrigger
                    value={TABS.EXPERT_METADATA}
                    className="w-auto min-w-[9rem] px-2.5"
                >
                    {t("Expert metadata")}
                </TabsTrigger>

                {isSignatureMode && (
                    <TabsTrigger value={TABS.PARAMETERS}>
                        {t("Parameters")}
                    </TabsTrigger>
                )}

                {IS_DEV_ENVIRONMENT && (
                    <TabsTrigger value={TABS.DEBUG}>{t("Debug")}</TabsTrigger>
                )}
            </TabsList>
            <TabsContent
                value={TABS.MARKINGS}
                className="w-full overflow-hidden"
            >
                <MarkingsInfo tableHeight={tableHeight} />
            </TabsContent>

            <TabsContent
                value={TABS.EXPERT_METADATA}
                className="w-full flex-1 min-h-0 overflow-auto"
            >
                <ExpertMetadataPanel />
            </TabsContent>

            {isSignatureMode && (
                <TabsContent
                    value={TABS.PARAMETERS}
                    className="w-full overflow-auto"
                >
                    <SignatureParamsInfo />
                </TabsContent>
            )}

            {IS_DEV_ENVIRONMENT && (
                <TabsContent
                    value={TABS.DEBUG}
                    className="w-full overflow-auto"
                >
                    <DebugInfo />
                </TabsContent>
            )}
        </Tabs>
    );
}
