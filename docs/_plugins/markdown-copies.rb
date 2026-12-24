# Publishes a clean Markdown copy of every post beside its HTML page
# (/ai/2026/01/01/post.html -> /ai/2026/01/01/post.md) for agents and readers.
require "json"
require_relative "../_tools/agent_files"

module MarkdownCopies
  # Fenced code is kept exactly as written.
  FENCE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n.*?^ {0,3}\1[`~]*[ \t]*$/m

  class File < Jekyll::StaticFile
    def initialize(site, url, text)
      super(site, site.source, ::File.dirname(url), ::File.basename(url))
      @text = text
    end

    def modified_time
      @site.time
    end

    def write(dest)
      path = destination(dest)
      FileUtils.mkdir_p(::File.dirname(path))
      ::File.write(path, @text, :encoding => "UTF-8", :mode => "wb")
      true
    end
  end

  module_function

  def register(post, payload)
    site = post.site
    return unless post.url.end_with?(".html")

    body = post.content
    if post.render_with_liquid?
      info = { :registers => { :site => site, :page => payload["page"] } }
      body = site.liquid_renderer.file("#{post.path} (markdown copy)").parse(body).render!(payload, info)
    end
    text = header(post, site) + clean(body, site.config["public_url"]).strip + "\n"
    site.static_files << File.new(site, post.url.sub(/\.html\z/, ".md"), text)
  end

  def header(post, site)
    author = site.config["author"]
    url = site.config["public_url"] + post.url
    title = post.data["title"].to_s
    fields = {
      "title"       => title,
      "author"      => author["name"],
      "author_url"  => author["url"],
      "date"        => post.date.strftime("%Y-%m-%d"),
      "url"         => url,
      "description" => post.data["description"],
      "topic"       => post.data["topic"],
      "unlisted"    => (true if post.data["hidden"]),
    }.compact
    text = <<~TEXT
      ---
      #{fields.map { |key, value| "#{key}: #{(value == true ? value : value.to_s).to_json}" }.join("\n")}
      ---

      # #{title}

      By [#{author["name"]}](#{author["url"]}). Originally published #{post.date.strftime("%B %-d, %Y")} at <#{url}>.
      If you use this, please credit #{author["name"]} and link to the original.

    TEXT
    points = Array(post.data["in_brief"])
    return text if points.empty?

    text + "## In brief\n\n#{points.map { |point| "- #{point}\n" }.join}\n"
  end

  # Drops HTML comments and kramdown attributes, and makes site links absolute.
  def clean(text, origin)
    text = text.gsub("\r\n", "\n")
    output = +""
    position = 0
    while (match = FENCE.match(text, position))
      output << clean_prose(text[position...match.begin(0)], origin) << match[0]
      position = match.end(0)
    end
    output << clean_prose(text[position..], origin)
  end

  def clean_prose(text, origin)
    text.gsub(/<!--.*?-->\n?/m, "")
      .gsub(/\{:[^}\n]*\}/, "")
      .gsub(%r{(\]\(<?)/(?!/)}) { "#{Regexp.last_match(1)}#{origin}/" }
      .gsub(%r{\b((?:src|href)=["'])/(?!/)}) { "#{Regexp.last_match(1)}#{origin}/" }
      .gsub(/\n{3,}/, "\n\n")
  end
end

Jekyll::Hooks.register :posts, :pre_render do |post, payload|
  MarkdownCopies.register(post, payload)
end

# Local previews get llms.txt here; publishing leaves it to the rebuild-agent-files job.
Jekyll::Hooks.register :site, :post_write do |site|
  AgentFiles.build(site.dest) unless Jekyll.env == "production"
end
