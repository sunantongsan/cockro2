-- Reuse one decoded image per illustration. The native GUI fallback also renders
-- the embedded art when a published place has Mesh / Image APIs switched off.
local storage = game:GetService("ReplicatedStorage"):WaitForChild("PotDuck")
local encoding = game:GetService("EncodingService")
local assets = game:GetService("AssetService")
local sizes = require(storage:WaitForChild("Sizes"))
local cache = {}
local Art = {}
local function pixels(layer)
    local count=sizes[layer.Parent.Name][layer.Name][3]
    local strings = {}
    for i=1,count do strings[i]=layer:WaitForChild(string.format("%03d",i-1)).Value end
    return encoding:DecompressBuffer(encoding:Base64Decode(buffer.fromstring(table.concat(strings))),Enum.CompressionAlgorithm.Zstd)
end

local function fallback(layer)
    local w,h=table.unpack(sizes[layer.Parent.Name][layer.Name])
    local rgba=pixels(layer)
    local canvas=Instance.new("Frame")
    canvas.BackgroundTransparency=1
    canvas.Size=UDim2.fromScale(1,1)
    canvas.BorderSizePixel=0
    for y=0,h-1 do
        for x=0,w-1,16 do
            local count=math.min(16,w-x)
            local colors,alpha={},{}
            local visible=false
            for i=0,count-1 do
                local p=((y*w)+x+i)*4
                local a=buffer.readu8(rgba,p+3)
                local t=i/math.max(1,count-1)
                colors[i+1]=ColorSequenceKeypoint.new(t,Color3.fromRGB(buffer.readu8(rgba,p),buffer.readu8(rgba,p+1),buffer.readu8(rgba,p+2)))
                alpha[i+1]=NumberSequenceKeypoint.new(t,1-a/255)
                if a>0 then visible=true end
            end
            if visible then
                if count==1 then
                    colors[2]=ColorSequenceKeypoint.new(1,colors[1].Value)
                    alpha[2]=NumberSequenceKeypoint.new(1,alpha[1].Value)
                end
                local strip=Instance.new("Frame")
                strip.BorderSizePixel=0
                strip.BackgroundColor3=Color3.new(1,1,1)
                strip.Size=UDim2.fromScale(count/w,1/h)
                strip.Position=UDim2.fromScale(x/w,y/h)
                local ink=Instance.new("UIGradient")
                ink.Color=ColorSequence.new(colors)
                ink.Transparency=NumberSequence.new(alpha)
                ink.Parent=strip
                strip.Parent=canvas
            end
        end
    end
    return canvas
end

function Art.draw(parent,name)
    local entry=cache[name]
    if not entry then
        local data=storage:WaitForChild("Art"):WaitForChild(name)
        local approved=data:GetAttribute("ImageAsset")
        if type(approved)=="string" and approved:match("^rbxassetid://%d+$") then
            entry={asset=approved}
            cache[name]=entry
        end
    end
    if not entry then
        local data=storage:WaitForChild("Art"):WaitForChild(name)
        local layer=data:WaitForChild("Full")
        local ok, img=pcall(function()
            local dimensions=sizes[name].Full
            local size=Vector2.new(dimensions[1],dimensions[2])
            local editable=assets:CreateEditableImage({Size=size})
            if not editable then return nil end
            editable:WritePixelsBuffer(Vector2.zero,size,pixels(layer))
            return editable
        end)
        entry={}
        if ok and img then entry.image=img else entry.template=fallback(data:WaitForChild("Small")) end
        cache[name]=entry
    end
    local view
    if entry.asset or entry.image then
        view=Instance.new("ImageLabel")
        view.BackgroundTransparency=1
        view.Size=UDim2.fromScale(1,1)
        if entry.asset then view.Image=entry.asset else view.ImageContent=Content.fromObject(entry.image) end
        view.ScaleType=Enum.ScaleType.Stretch
    else
        view=entry.template:Clone()
    end
    view.Name=name
    view.Parent=parent
    return view
end
return Art
