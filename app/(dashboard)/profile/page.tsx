"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { CheckCircle2, Circle, Loader2, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ExperienceSection } from "./_components/experience-section";
import { EducationSection } from "./_components/education-section";
import { SkillsSection } from "./_components/skills-section";

// ---------------------------------------------------------------------------
// Schema + types
// ---------------------------------------------------------------------------
const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().min(1, "Last name is required").max(50),
  headline: z.string().max(120, "Headline must be 120 characters or fewer").optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(200).optional(),
  linkedIn: z.string().max(300).optional(),
  website: z.string().max(300).optional(),
  summary: z.string().max(2000).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const trackedFields: (keyof ProfileFormValues)[] = [
  "firstName",
  "lastName",
  "headline",
  "phone",
  "location",
  "summary",
];

function getCompletionCount(values: ProfileFormValues): number {
  return trackedFields.filter((key) => {
    const val = values[key];
    return typeof val === "string" && val.trim().length > 0;
  }).length;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function ProfilePage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userEmail, setUserEmail] = useState("");

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      headline: "",
      phone: "",
      location: "",
      linkedIn: "",
      website: "",
      summary: "",
    },
  });

  const watchedValues = form.watch();
  const completionCount = getCompletionCount(watchedValues);
  const completionTotal = trackedFields.length;

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile");
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data.email) setUserEmail(data.email);
        if (data.profile) {
          form.reset({
            firstName: data.profile.firstName ?? "",
            lastName: data.profile.lastName ?? "",
            headline: data.profile.headline ?? "",
            phone: data.profile.phone ?? "",
            location: data.profile.location ?? "",
            linkedIn: data.profile.linkedIn ?? "",
            website: data.profile.website ?? "",
            summary: data.profile.summary ?? "",
          });
        }
      } catch {
        // Non-fatal
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, [form]);

  async function onSubmit(values: ProfileFormValues) {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      toast.success("Profile saved.");
    } catch {
      toast.error("Unable to reach the server. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground text-sm">
          Your professional background and career preferences.
        </p>
      </div>

      <div className="bg-card ring-foreground/10 flex items-center gap-3 rounded-xl p-4 ring-1">
        {completionCount === completionTotal ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
        ) : (
          <Circle className="text-muted-foreground h-5 w-5 shrink-0" />
        )}
        <div>
          <p className="text-sm font-medium">
            Profile completion: {completionCount} / {completionTotal} fields
          </p>
          <p className="text-muted-foreground text-xs">
            {completionCount === completionTotal
              ? "All key fields are filled out."
              : "Fill in your details to complete your profile."}
          </p>
        </div>
      </div>

      <Tabs defaultValue="identity">
        <TabsList
          variant="line"
          className="mb-6 h-auto w-full justify-start gap-0 rounded-none border-b bg-transparent pb-0"
        >
          <TabsTrigger value="identity" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Identity &amp; Contact
          </TabsTrigger>
          <TabsTrigger
            value="experience"
            className="[&::after]:bg-foreground rounded-none px-4 pb-3"
          >
            Experience
          </TabsTrigger>
          <TabsTrigger
            value="education"
            className="[&::after]:bg-foreground rounded-none px-4 pb-3"
          >
            Education
          </TabsTrigger>
          <TabsTrigger value="skills" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Skills
          </TabsTrigger>
        </TabsList>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 1 — Identity & Contact                                         */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="identity">
          {isLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-muted-foreground">Loading profile…</span>
            </div>
          ) : (
            <Form {...form}>
              <div className="flex flex-col gap-6">
                <Card className="w-full max-w-2xl shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg">Identity &amp; Contact</CardTitle>
                    <CardDescription>Your name and contact information.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="bg-muted/50 text-muted-foreground flex items-center gap-2 rounded-md px-3 py-2 text-xs">
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        First name, last name, and email can only be changed in{" "}
                        <a href="/settings" className="font-medium underline">
                          Settings
                        </a>
                        .
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="firstName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">First name *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="First name"
                                {...field}
                                disabled
                                className="bg-muted/50 cursor-not-allowed"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="lastName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Last name *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Last name"
                                {...field}
                                disabled
                                className="bg-muted/50 cursor-not-allowed"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-semibold">Email</label>
                      <Input
                        value={userEmail}
                        disabled
                        className="bg-muted/50 mt-1 cursor-not-allowed"
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="headline"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="font-semibold">Headline</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Senior Software Engineer" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Phone</FormLabel>
                            <FormControl>
                              <Input placeholder="(555) 123-4567" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="location"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Location</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. New York, NY" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="linkedIn"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">LinkedIn URL</FormLabel>
                            <FormControl>
                              <Input placeholder="https://linkedin.com/in/..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="website"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Website</FormLabel>
                            <FormControl>
                              <Input placeholder="https://your-site.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card className="w-full max-w-2xl shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg">Professional Summary</CardTitle>
                    <CardDescription>
                      A brief paragraph about your background and goals.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <FormField
                      control={form.control}
                      name="summary"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="font-semibold">Summary</FormLabel>
                          <FormControl>
                            <textarea
                              className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[120px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                              placeholder="Write a brief summary about your professional background, key skills, and career objectives…"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>

                <div className="max-w-2xl">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    disabled={isSubmitting}
                    onClick={form.handleSubmit(onSubmit)}
                  >
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isSubmitting ? "Saving…" : "Save Profile"}
                  </Button>
                </div>
              </div>
            </Form>
          )}
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 2 — Experience                                                 */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="experience">
          <ExperienceSection />
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 3 — Education                                                  */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="education">
          <EducationSection />
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 4 — Skills                                                     */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="skills">
          <SkillsSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
