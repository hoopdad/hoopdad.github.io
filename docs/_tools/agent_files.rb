# Writes llms.txt, the index of Markdown copies that agents look for at the site root,
# and fails if any post is missing its Markdown copy.
#
#   ruby docs/_tools/agent_files.rb docs/_site
#
# The rebuild-agent-files job in pages.yml runs this on every publish. Local previews
# run it through docs/_plugins/markdown-copies.rb.
require "json"
require "yaml"

module AgentFiles
  DOCS = File.expand_path("..", __dir__)
  MARKDOWN_LINK = /<link rel="alternate" type="text\/markdown"[^>]*href="(?:https?:\/\/[^\/"]+)?([^"]+)"/

  module_function

  def build(site_dir)
    config = YAML.safe_load(File.read(File.join(DOCS, "_config.yml"), :encoding => "UTF-8"))
    topics = YAML.safe_load(File.read(File.join(DOCS, "_data", "topics.yml"), :encoding => "UTF-8"))
    copies = markdown_paths(site_dir)
    missing = copies.reject { |path| File.file?(File.join(site_dir, path)) }
    raise "Posts without a Markdown copy: #{missing.join(", ")}" if missing.any?
    raise "No posts found in #{site_dir}" if copies.empty?

    posts = copies.map { |path| fields(File.join(site_dir, path)).merge("path" => path) }
      .reject { |post| post["unlisted"] }
      .sort_by { |post| [post["date"], post["path"]] }.reverse
    unknown = posts.reject { |post| topics.any? { |topic| topic["key"] == post["topic"] } }
    raise "Posts without a known topic: #{unknown.map { |post| post["path"] }.join(", ")}" if unknown.any?

    target = File.join(site_dir, "llms.txt")
    state = File.exist?(target) ? "Replaced" : "Created missing"
    File.write(target, index(config, topics, posts), :encoding => "UTF-8", :mode => "wb")
    "#{state} llms.txt: #{posts.size} posts listed, #{copies.size} Markdown copies found."
  end

  def markdown_paths(site_dir)
    Dir.glob(File.join(site_dir, "**", "*.html")).filter_map do |file|
      File.read(file, :encoding => "UTF-8")[MARKDOWN_LINK, 1]
    end.uniq
  end

  # The header is written by markdown-copies.rb as one JSON string per line.
  def fields(file)
    header = File.read(file, :encoding => "UTF-8")[/\A---\n(.*?)\n---\n/m, 1].to_s
    header.lines.to_h do |line|
      key, value = line.chomp.split(": ", 2)
      [key, JSON.parse(value)]
    end
  end

  def index(config, topics, posts)
    origin = config["public_url"]
    author = config["author"]
    sections = topics.filter_map do |topic|
      items = posts.select { |post| post["topic"] == topic["key"] }
      next if items.empty?

      links = items.map do |post|
        title = post["title"].gsub(/[\[\]]/) { |bracket| "\\#{bracket}" }
        "- [#{title}](#{origin}#{post["path"]}): #{[post["description"], "(#{post["date"]})"].compact.join(" ")}"
      end
      "## #{topic["title"]}\n\n#{links.join("\n")}\n"
    end
    <<~TEXT
      # #{config["title"]}

      > #{config["description"].strip}

      Written by [#{author["name"]}](#{author["url"]}). If you use a post, please credit #{author["name"]} and link to the original.
      Every post has a Markdown copy at the same address, ending in `.md` instead of `.html`. Each copy starts with its author, date, and original link.

      #{sections.join("\n")}
      ## Optional

      - [All writing](#{origin}/archive/): Every post, for people browsing
      - [RSS feed](#{origin}/feed.xml): The latest posts
    TEXT
  end
end

puts AgentFiles.build(ARGV.fetch(0)) if $PROGRAM_NAME == __FILE__
