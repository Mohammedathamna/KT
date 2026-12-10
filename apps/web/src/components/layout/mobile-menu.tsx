"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ButtonLink, CloseIcon, MenuIcon } from "@/components/ui";
import { LanguageSelector } from "./language-selector";
import { assessmentHref, mainNav } from "./nav-items";
import { NavLink } from "./nav-link";

/**
 * Navigation for small screens: an accessible dialog (Radix) that traps focus,
 * closes with Escape and returns focus to the menu button. Opens from the end side
 * (right in English, left in Arabic).
 */
export function MobileMenu() {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={t("openMenu")}
        className="inline-flex size-11 items-center justify-center rounded-lg text-navy hover:bg-gray-light lg:hidden"
      >
        <MenuIcon />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-navy/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 end-0 z-50 flex w-full max-w-sm flex-col gap-6 overflow-y-auto bg-white p-6 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-bold text-navy">{t("menuTitle")}</Dialog.Title>
            <Dialog.Close
              aria-label={t("closeMenu")}
              className="inline-flex size-11 items-center justify-center rounded-lg text-navy hover:bg-gray-light"
            >
              <CloseIcon />
            </Dialog.Close>
          </div>
          <nav aria-label={t("label")}>
            <ul className="flex flex-col gap-1">
              {mainNav.map((item) => (
                <li key={item.key}>
                  <NavLink href={item.href} onNavigate={close} className="w-full text-base">
                    {t(item.key)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <ButtonLink href={assessmentHref} size="lg" onClick={close}>
            {t("getStarted")}
          </ButtonLink>
          <LanguageSelector className="self-start" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
